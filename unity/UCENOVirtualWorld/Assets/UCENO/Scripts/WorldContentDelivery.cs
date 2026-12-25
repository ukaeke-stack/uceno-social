using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.AddressableAssets;
using UnityEngine.ResourceManagement.AsyncOperations;
using UnityEngine.ResourceManagement.ResourceLocations;
using UnityEngine.ResourceManagement.ResourceProviders;
using UnityEngine.SceneManagement;

namespace UCENO.VirtualWorld
{
    /// <summary>
    /// Downloads labeled world content on demand. Addressables owns the persistent
    /// cache; this component never stores bearer tokens or private download URLs.
    /// Configure the remote catalog through the Inspector/build profile.
    /// </summary>
    public sealed class WorldContentDelivery : MonoBehaviour
    {
        [SerializeField] private string remoteCatalogUrl;
        [SerializeField] private string[] preloadLabels = Array.Empty<string>();
        [SerializeField, Min(1)] private int maxAttempts = 3;
        [SerializeField, Min(0.25f)] private float retryDelaySeconds = 2f;
        [SerializeField, Min(0)] private long minimumCacheHeadroomBytes = 536870912;
        [SerializeField, Min(1)] private int maxConcurrentResidentLabels = 4;

        public event Action<string, float> ProgressChanged;
        public event Action<string> StatusChanged;
        public event Action<string> ContentReady;
        public event Action<string> ContentFailed;

        private bool shuttingDown;

        private readonly HashSet<string> readyLabels = new HashSet<string>(StringComparer.Ordinal);
        private readonly HashSet<string> ensureInProgress = new HashSet<string>(StringComparer.Ordinal);
        private readonly Dictionary<string, SharedContentRequestGroup> ensureWaiters =
            new Dictionary<string, SharedContentRequestGroup>(StringComparer.Ordinal);
        private readonly Dictionary<string, AsyncOperationHandle<IList<UnityEngine.Object>>> residentHandles =
            new Dictionary<string, AsyncOperationHandle<IList<UnityEngine.Object>>>(StringComparer.Ordinal);
        private readonly Dictionary<string, int> residencyReferences =
            new Dictionary<string, int>(StringComparer.Ordinal);
        private readonly HashSet<string> residencyLoads = new HashSet<string>(StringComparer.Ordinal);
        private readonly Dictionary<string, AsyncOperationHandle<IList<UnityEngine.Object>>> pendingLoadHandles =
            new Dictionary<string, AsyncOperationHandle<IList<UnityEngine.Object>>>(StringComparer.Ordinal);
        private readonly Dictionary<string, AsyncOperationHandle<long>> pendingSizeHandles =
            new Dictionary<string, AsyncOperationHandle<long>>(StringComparer.Ordinal);
        private readonly Dictionary<string, AsyncOperationHandle<IResourceLocator>> pendingCatalogHandles =
            new Dictionary<string, AsyncOperationHandle<IResourceLocator>>(StringComparer.Ordinal);
        private readonly Dictionary<string, AsyncOperationHandle> pendingInitializationHandles =
            new Dictionary<string, AsyncOperationHandle>(StringComparer.Ordinal);
        private readonly Dictionary<string, AsyncOperationHandle<List<string>>> pendingCatalogCheckHandles =
            new Dictionary<string, AsyncOperationHandle<List<string>>>(StringComparer.Ordinal);
        private readonly Dictionary<string, AsyncOperationHandle<List<IResourceLocator>>> pendingCatalogUpdateHandles =
            new Dictionary<string, AsyncOperationHandle<List<IResourceLocator>>>(StringComparer.Ordinal);
        private readonly Dictionary<string, AsyncOperationHandle<IList<IResourceLocation>>> pendingLocationHandles =
            new Dictionary<string, AsyncOperationHandle<IList<IResourceLocation>>>(StringComparer.Ordinal);
        private readonly Dictionary<string, AsyncOperationHandle> pendingDependencyHandles =
            new Dictionary<string, AsyncOperationHandle>(StringComparer.Ordinal);
        private readonly Dictionary<string, AsyncOperationHandle<SceneInstance>> residentSceneHandles =
            new Dictionary<string, AsyncOperationHandle<SceneInstance>>(StringComparer.Ordinal);
        private readonly Dictionary<string, AsyncOperationHandle<SceneInstance>> pendingSceneHandles =
            new Dictionary<string, AsyncOperationHandle<SceneInstance>>(StringComparer.Ordinal);
        private readonly HashSet<string> sceneUnloads = new HashSet<string>(StringComparer.Ordinal);
        private bool initialized;
        private bool initializing;

        public bool IsInitialized => initialized;

        private IEnumerator Start()
        {
            yield return InitializeRoutine(null);
        }

        public ContentRequest EnsureContent(string label, Action<bool, string> completed = null)
        {
            var request = new ContentRequest();
            if (shuttingDown)
            {
                request.TryComplete((ok, error) => InvokeEnsureCompletion(completed, ok, error),
                    false, "Content delivery is shutting down.");
                return request;
            }

            if (string.IsNullOrWhiteSpace(label))
            {
                request.TryComplete((ok, error) => InvokeEnsureCompletion(completed, ok, error),
                    false, "A content label is required.");
                return request;
            }

            string normalizedLabel = label.Trim();
            SharedContentRequestGroup waiters = GetOrStartSharedEnsureContent(normalizedLabel);
            Action unregister = waiters.Add((ok, error) =>
            {
                request.TryComplete((succeeded, failure) =>
                    InvokeEnsureCompletion(completed, succeeded, failure), ok, error);
            });
            request.SetCancellation(unregister);
            return request;
        }

        // A consumer callback must not abort the shared completion fan-out and
        // prevent unrelated waiters from receiving the same download result.
        private void InvokeEnsureCompletion(Action<bool, string> completed, bool succeeded, string error)
        {
            if (completed == null) return;
            try
            {
                completed(succeeded, error);
            }
            catch (Exception exception)
            {
                Debug.LogException(exception, this);
            }
        }

        public void AcquireContent(string label, Action<bool, string> completed = null)
        {
            if (shuttingDown)
            {
                InvokeEnsureCompletion(completed, false, "Content delivery is shutting down.");
                return;
            }

            if (string.IsNullOrWhiteSpace(label))
            {
                completed?.Invoke(false, "A content label is required.");
                return;
            }
            StartCoroutine(AcquireContentRoutine(label.Trim(), completed));
        }

        private IEnumerator AcquireContentRoutine(string label, Action<bool, string> completed)
        {
            bool downloaded = false;
            string downloadError = null;
            yield return EnsureContentSharedRoutine(label, (ok, error) =>
            {
                downloaded = ok;
                downloadError = error;
            });
            if (!downloaded)
            {
                completed?.Invoke(false, downloadError);
                yield break;
            }

            // Coalesce concurrent loads for the same label. A successful lease
            // keeps its Addressables handle alive until every consumer releases it.
            while (residencyLoads.Contains(label) || sceneUnloads.Contains(label)) yield return null;
            if (residentHandles.ContainsKey(label) || residentSceneHandles.ContainsKey(label))
            {
                residencyReferences[label] = residencyReferences[label] + 1;
                completed?.Invoke(true, null);
                yield break;
            }

            if (residentHandles.Count + residentSceneHandles.Count + residencyLoads.Count >=
                Mathf.Max(1, maxConcurrentResidentLabels))
            {
                completed?.Invoke(false, "The active resident-label limit has been reached. Leave another area before loading this one.");
                ContentFailed?.Invoke(label);
                yield break;
            }

            residencyLoads.Add(label);
            if (IsDistrictSceneLabel(label))
            {
                // Resolve the label specifically as a scene before loading it. A
                // generic label lookup can also match prefabs or other assets;
                // accepting those would make the gateway believe a district is
                // resident when no additive scene was actually loaded.
                AsyncOperationHandle<IList<IResourceLocation>> sceneLocations =
                    Addressables.LoadResourceLocationsAsync(label, typeof(SceneInstance));
                pendingLocationHandles[label] = sceneLocations;
                yield return sceneLocations;
                pendingLocationHandles.Remove(label);
                bool hasSingleScene = sceneLocations.Status == AsyncOperationStatus.Succeeded &&
                    sceneLocations.Result != null && sceneLocations.Result.Count == 1;
                IResourceLocation sceneLocation = hasSingleScene ? sceneLocations.Result[0] : null;
                if (sceneLocations.IsValid()) Addressables.Release(sceneLocations);
                if (!hasSingleScene || sceneLocation == null)
                {
                    residencyLoads.Remove(label);
                    completed?.Invoke(false, "District content label must resolve to exactly one Addressables scene.");
                    ContentFailed?.Invoke(label);
                    yield break;
                }

                // Load by the resolved scene location rather than assuming the
                // gateway label is also the scene's address/key.
                AsyncOperationHandle<SceneInstance> sceneLoad =
                    Addressables.LoadSceneAsync(sceneLocation, LoadSceneMode.Additive, true);
                pendingSceneHandles[label] = sceneLoad;
                StatusChanged?.Invoke("Loading district scene " + label + "...");
                while (!sceneLoad.IsDone)
                {
                    ProgressChanged?.Invoke(label, sceneLoad.PercentComplete);
                    yield return null;
                }
                pendingSceneHandles.Remove(label);
                residencyLoads.Remove(label);
                if (sceneLoad.Status != AsyncOperationStatus.Succeeded)
                {
                    if (sceneLoad.IsValid()) Addressables.Release(sceneLoad);
                    completed?.Invoke(false, "District scene could not be loaded additively. Check its Addressables entry and remote catalog.");
                    ContentFailed?.Invoke(label);
                    yield break;
                }

                ProgressChanged?.Invoke(label, 1f);
                residentSceneHandles[label] = sceneLoad;
                residencyReferences[label] = 1;
                StatusChanged?.Invoke(label + " scene loaded additively.");
                completed?.Invoke(true, null);
                yield break;
            }

            AsyncOperationHandle<IList<UnityEngine.Object>> load =
                Addressables.LoadAssetsAsync<UnityEngine.Object>(label, null);
            pendingLoadHandles[label] = load;
            yield return load;
            pendingLoadHandles.Remove(label);
            residencyLoads.Remove(label);
            if (load.Status != AsyncOperationStatus.Succeeded || load.Result == null || load.Result.Count == 0)
            {
                Addressables.Release(load);
                completed?.Invoke(false, "Downloaded content could not be loaded into memory.");
                ContentFailed?.Invoke(label);
                yield break;
            }

            residentHandles[label] = load;
            residencyReferences[label] = 1;
            StatusChanged?.Invoke(label + " loaded into memory.");
            completed?.Invoke(true, null);
        }

        public void ReleaseContent(string label)
        {
            if (shuttingDown) return;
            if (string.IsNullOrWhiteSpace(label) || !residencyReferences.TryGetValue(label, out int count))
                return;
            if (count > 1)
            {
                residencyReferences[label] = count - 1;
                return;
            }

            residencyReferences.Remove(label);
            if (residentSceneHandles.TryGetValue(label, out AsyncOperationHandle<SceneInstance> sceneHandle))
            {
                residentSceneHandles.Remove(label);
                sceneUnloads.Add(label);
                StartCoroutine(UnloadSceneRoutine(label, sceneHandle));
                return;
            }
            if (residentHandles.TryGetValue(label, out AsyncOperationHandle<IList<UnityEngine.Object>> handle))
            {
                residentHandles.Remove(label);
                Addressables.Release(handle);
                StatusChanged?.Invoke(label + " released from memory.");
                StartCoroutine(UnloadUnusedAssetsRoutine());
            }
        }

        private static bool IsDistrictSceneLabel(string label)
        {
            if (string.IsNullOrWhiteSpace(label))
                return false;

            // City catalogue labels follow:
            //   world-city-{cityId}                 (catalogue/root content)
            //   world-city-{cityId}-{districtId}     (additive district scene)
            // Keep the legacy explicit prefix compatible, but do not mistake
            // the three-part city root label for an additive scene address.
            if (label.StartsWith("world-city-district-", StringComparison.Ordinal))
                return true;

            string[] parts = label.Split('-');
            return parts.Length >= 4 &&
                string.Equals(parts[0], "world", StringComparison.Ordinal) &&
                string.Equals(parts[1], "city", StringComparison.Ordinal);
        }

        private IEnumerator UnloadSceneRoutine(string label, AsyncOperationHandle<SceneInstance> handle)
        {
            if (handle.IsValid())
            {
                AsyncOperationHandle<SceneInstance> unload = Addressables.UnloadSceneAsync(handle, false);
                yield return unload;
                if (unload.IsValid()) Addressables.Release(unload);
            }
            sceneUnloads.Remove(label);
            StatusChanged?.Invoke(label + " additive scene unloaded.");
            yield return Resources.UnloadUnusedAssets();
        }

        private IEnumerator UnloadUnusedAssetsRoutine()
        {
            // Addressables releases its references immediately; Unity performs
            // the final native-object reclamation asynchronously.
            yield return Resources.UnloadUnusedAssets();
        }

        private void OnDestroy()
        {
            shuttingDown = true;
            // Coroutines stop with this component, but EnsureContent callers may
            // still be waiting on the shared groups. Fail them explicitly so no
            // external consumer is left with a request that can never complete.
            var pendingWaiterGroups = new List<SharedContentRequestGroup>(ensureWaiters.Values);
            foreach (SharedContentRequestGroup waiters in pendingWaiterGroups)
            {
                waiters.Complete(
                    false,
                    "Content delivery was destroyed before the shared request completed.",
                    exception => Debug.LogException(exception));
            }

            foreach (AsyncOperationHandle<IList<UnityEngine.Object>> handle in residentHandles.Values)
                if (handle.IsValid()) Addressables.Release(handle);
            // Coroutines stop when this component is destroyed, but Addressables
            // operations already submitted to ResourceManager continue. Releasing an
            // unfinished handle here can drop ownership while the operation is still
            // using it. Release completed operations now and defer unfinished ones
            // until their completion callback.
            foreach (AsyncOperationHandle<IList<UnityEngine.Object>> handle in pendingLoadHandles.Values)
                ReleaseHandleAfterCompletion(handle);
            foreach (AsyncOperationHandle<long> handle in pendingSizeHandles.Values)
                ReleaseHandleAfterCompletion(handle);
            foreach (AsyncOperationHandle<IResourceLocator> handle in pendingCatalogHandles.Values)
                ReleaseHandleAfterCompletion(handle);
            foreach (AsyncOperationHandle handle in pendingInitializationHandles.Values)
                ReleaseHandleAfterCompletion(handle);
            foreach (AsyncOperationHandle<List<string>> handle in pendingCatalogCheckHandles.Values)
                ReleaseHandleAfterCompletion(handle);
            foreach (AsyncOperationHandle<List<IResourceLocator>> handle in pendingCatalogUpdateHandles.Values)
                ReleaseHandleAfterCompletion(handle);
            foreach (AsyncOperationHandle<IList<IResourceLocation>> handle in pendingLocationHandles.Values)
                ReleaseHandleAfterCompletion(handle);
            foreach (AsyncOperationHandle handle in pendingDependencyHandles.Values)
                ReleaseHandleAfterCompletion(handle);
            foreach (AsyncOperationHandle<SceneInstance> handle in residentSceneHandles.Values)
            {
                if (handle.IsValid()) Addressables.UnloadSceneAsync(handle, true);
            }
            foreach (AsyncOperationHandle<SceneInstance> handle in pendingSceneHandles.Values)
            {
                if (!handle.IsValid()) continue;
                if (handle.IsDone)
                {
                    if (handle.Status == AsyncOperationStatus.Succeeded)
                        Addressables.UnloadSceneAsync(handle, true);
                    else
                        Addressables.Release(handle);
                    continue;
                }

                // A scene load cannot be cancelled safely once Addressables has
                // started it. If this component is destroyed mid-load, unload
                // the scene as soon as the operation completes instead of
                // calling UnloadSceneAsync on an incomplete SceneInstance.
                handle.Completed += operation =>
                {
                    if (operation.Status == AsyncOperationStatus.Succeeded)
                        Addressables.UnloadSceneAsync(operation, true);
                    else if (operation.IsValid())
                        Addressables.Release(operation);
                };
            }
            pendingLoadHandles.Clear();
            pendingSizeHandles.Clear();
            pendingCatalogHandles.Clear();
            pendingCatalogCheckHandles.Clear();
            pendingCatalogUpdateHandles.Clear();
            pendingInitializationHandles.Clear();
            pendingDependencyHandles.Clear();
            residentHandles.Clear();
            residentSceneHandles.Clear();
            pendingSceneHandles.Clear();
            sceneUnloads.Clear();
            residencyReferences.Clear();
            residencyLoads.Clear();
            ensureInProgress.Clear();
            ensureWaiters.Clear();
        }

        private static void ReleaseHandleAfterCompletion<T>(AsyncOperationHandle<T> handle)
        {
            if (!handle.IsValid()) return;
            if (handle.IsDone)
            {
                Addressables.Release(handle);
                return;
            }

            handle.Completed += operation =>
            {
                if (operation.IsValid()) Addressables.Release(operation);
            };
        }

        private static void ReleaseHandleAfterCompletion(AsyncOperationHandle handle)
        {
            if (!handle.IsValid()) return;
            if (handle.IsDone)
            {
                Addressables.Release(handle);
                return;
            }

            handle.Completed += operation =>
            {
                if (operation.IsValid()) Addressables.Release(operation);
            };
        }

        public void PreloadConfiguredContent(Action<bool, string> completed = null)
        {
            if (shuttingDown)
            {
                InvokeEnsureCompletion(completed, false, "Content delivery is shutting down.");
                return;
            }

            StartCoroutine(PreloadRoutine(completed));
        }

        private IEnumerator InitializeRoutine(Action<bool, string> completed)
        {
            if (initialized)
            {
                completed?.Invoke(true, null);
                yield break;
            }
            if (initializing)
            {
                while (initializing) yield return null;
                completed?.Invoke(initialized, initialized ? null : "Content delivery initialization failed.");
                yield break;
            }

            initializing = true;
            StatusChanged?.Invoke("Initializing content delivery...");
            AsyncOperationHandle init = Addressables.InitializeAsync();
            pendingInitializationHandles["addressables"] = init;
            yield return init;
            pendingInitializationHandles.Remove("addressables");
            if (init.Status != AsyncOperationStatus.Succeeded)
            {
                if (init.IsValid()) Addressables.Release(init);
                initializing = false;
                StatusChanged?.Invoke("Content service unavailable. Retry when connected.");
                completed?.Invoke(false, "Addressables initialization failed.");
                yield break;
            }
            Addressables.Release(init);

            // Load the explicitly configured remote world catalog before checking
            // for updates. Checking first only inspects the built-in catalog and can
            // miss every district entry published in this remote catalog.
            if (!string.IsNullOrWhiteSpace(remoteCatalogUrl))
            {
                string catalogUrl = remoteCatalogUrl.Trim();
                if (!Uri.TryCreate(catalogUrl, UriKind.Absolute, out Uri parsedCatalogUrl) ||
                    parsedCatalogUrl.Scheme != Uri.UriSchemeHttps)
                {
                    initializing = false;
                    StatusChanged?.Invoke("Remote world catalog URL is invalid.");
                    completed?.Invoke(false, "Remote catalog URL must be an absolute HTTPS URL.");
                    yield break;
                }

                AsyncOperationHandle<IResourceLocator> catalog =
                    Addressables.LoadContentCatalogAsync(catalogUrl, false);
                pendingCatalogHandles[catalogUrl] = catalog;
                yield return catalog;
                pendingCatalogHandles.Remove(catalogUrl);
                bool catalogLoaded = catalog.Status == AsyncOperationStatus.Succeeded;
                // The locator remains registered with Addressables after the
                // operation handle is released; retaining this handle leaks one
                // reference on every initialization/retry cycle.
                if (catalog.IsValid()) Addressables.Release(catalog);
                if (!catalogLoaded)
                {
                    initializing = false;
                    StatusChanged?.Invoke("World content catalog could not be reached.");
                    completed?.Invoke(false, "Remote catalog load failed.");
                    yield break;
                }
            }

            // Refresh the loaded remote catalog before resolving any city/district
            // labels. Addressables caches downloaded bundles; catalog updates let
            // existing installs discover newly published or versioned content.
            AsyncOperationHandle<List<string>> catalogCheck = Addressables.CheckForCatalogUpdates(false);
            pendingCatalogCheckHandles["catalog-check"] = catalogCheck;
            yield return catalogCheck;
            pendingCatalogCheckHandles.Remove("catalog-check");
            if (catalogCheck.Status != AsyncOperationStatus.Succeeded)
            {
                if (catalogCheck.IsValid()) Addressables.Release(catalogCheck);
                initializing = false;
                StatusChanged?.Invoke("Remote world catalog could not be checked. Retry when connected.");
                completed?.Invoke(false, "Remote catalog update check failed.");
                yield break;
            }
            if (catalogCheck.Result != null && catalogCheck.Result.Count > 0)
            {
                AsyncOperationHandle<List<IResourceLocator>> catalogUpdate =
                    Addressables.UpdateCatalogs(catalogCheck.Result, false);
                pendingCatalogUpdateHandles["catalog-update"] = catalogUpdate;
                yield return catalogUpdate;
                pendingCatalogUpdateHandles.Remove("catalog-update");
                Addressables.Release(catalogCheck);
                if (catalogUpdate.Status != AsyncOperationStatus.Succeeded)
                {
                    if (catalogUpdate.IsValid()) Addressables.Release(catalogUpdate);
                    initializing = false;
                    StatusChanged?.Invoke("Remote world catalog update failed. Retry when connected.");
                    completed?.Invoke(false, "Remote catalog update failed.");
                    yield break;
                }
                Addressables.Release(catalogUpdate);
            }
            else Addressables.Release(catalogCheck);

            initialized = true;
            initializing = false;
            StatusChanged?.Invoke("Content service ready.");
            completed?.Invoke(true, null);
        }

        private SharedContentRequestGroup GetOrStartSharedEnsureContent(string label)
        {
            if (ensureWaiters.TryGetValue(label, out SharedContentRequestGroup existing))
                return existing;

            var waiters = new SharedContentRequestGroup();
            ensureWaiters[label] = waiters;
            ensureInProgress.Add(label);
            StartCoroutine(CompleteSharedEnsureContentRoutine(label, waiters));
            return waiters;
        }

        private IEnumerator CompleteSharedEnsureContentRoutine(
            string label, SharedContentRequestGroup waiters)
        {
            bool result = false;
            string resultError = null;
            yield return EnsureContentRoutine(label, (ok, message) =>
            {
                result = ok;
                resultError = message;
            });

            if (ensureWaiters.TryGetValue(label, out SharedContentRequestGroup current) &&
                ReferenceEquals(current, waiters))
            {
                ensureWaiters.Remove(label);
                ensureInProgress.Remove(label);
            }
            waiters.Complete(result, resultError, exception => Debug.LogException(exception, this));
        }

        private IEnumerator EnsureContentSharedRoutine(string label, Action<bool, string> completed)
        {
            SharedContentRequestGroup waiters = GetOrStartSharedEnsureContent(label);
            bool finished = false;
            bool succeeded = false;
            string error = null;
            Action unregister = waiters.Add((ok, message) =>
            {
                succeeded = ok;
                error = message;
                finished = true;
            });
            while (!finished) yield return null;
            unregister();
            completed?.Invoke(succeeded, error);
        }

        private IEnumerator EnsureContentRoutine(string label, Action<bool, string> completed)
        {
            bool initOk = false;
            string initError = null;
            yield return InitializeRoutine((ok, error) => { initOk = ok; initError = error; });
            if (!initOk)
            {
                completed?.Invoke(false, initError);
                ContentFailed?.Invoke(label);
                yield break;
            }

            if (readyLabels.Contains(label))
            {
                completed?.Invoke(true, null);
                yield break;
            }

            // A zero-byte download size is also returned for an unknown key.
            // Resolve the label first so a typo cannot be reported as ready.
            AsyncOperationHandle<IList<IResourceLocation>> locations =
                Addressables.LoadResourceLocationsAsync(label);
            pendingLocationHandles[label] = locations;
            yield return locations;
            pendingLocationHandles.Remove(label);
            bool hasLocations = locations.Status == AsyncOperationStatus.Succeeded &&
                locations.Result != null && locations.Result.Count > 0;
            if (locations.IsValid()) Addressables.Release(locations);
            if (!hasLocations)
            {
                StatusChanged?.Invoke("No Addressables entries were found for " + label + ".");
                ContentFailed?.Invoke(label);
                completed?.Invoke(false, "No Addressables entries were found for this content label.");
                yield break;
            }

            string lastError = "Download did not complete.";
            int attempts = Mathf.Max(1, maxAttempts);
            float retryDelay = Mathf.Max(0.25f, retryDelaySeconds);
            for (int attempt = 1; attempt <= attempts; attempt++)
            {
                StatusChanged?.Invoke("Preparing " + label + " (attempt " + attempt + ")...");
                AsyncOperationHandle<long> sizeHandle = Addressables.GetDownloadSizeAsync(label);
                pendingSizeHandles[label] = sizeHandle;
                yield return sizeHandle;
                pendingSizeHandles.Remove(label);
                if (sizeHandle.Status != AsyncOperationStatus.Succeeded)
                {
                    lastError = "Could not calculate the content download size.";
                    if (sizeHandle.IsValid()) Addressables.Release(sizeHandle);
                    if (attempt < attempts)
                        yield return new WaitForSecondsRealtime(retryDelay * attempt);
                    continue;
                }

                long bytes = sizeHandle.Result;
                Addressables.Release(sizeHandle);
                if (bytes > 0 && !HasCacheCapacity(bytes, out string storageError))
                {
                    lastError = storageError;
                    StatusChanged?.Invoke(lastError);
                    ContentFailed?.Invoke(label);
                    completed?.Invoke(false, lastError);
                    yield break;
                }
                if (bytes <= 0)
                {
                    readyLabels.Add(label);
                    ProgressChanged?.Invoke(label, 1f);
                    ContentReady?.Invoke(label);
                    completed?.Invoke(true, null);
                    yield break;
                }

                AsyncOperationHandle download = Addressables.DownloadDependenciesAsync(label, false);
                pendingDependencyHandles[label] = download;
                while (!download.IsDone)
                {
                    ProgressChanged?.Invoke(label, download.PercentComplete);
                    yield return null;
                }

                pendingDependencyHandles.Remove(label);
                if (download.Status == AsyncOperationStatus.Succeeded)
                {
                    ProgressChanged?.Invoke(label, 1f);
                    readyLabels.Add(label);
                    Addressables.Release(download);
                    StatusChanged?.Invoke(label + " is ready.");
                    ContentReady?.Invoke(label);
                    completed?.Invoke(true, null);
                    yield break;
                }

                lastError = "Download failed. Check the connection and retry.";
                Addressables.Release(download);
                if (attempt < attempts)
                    yield return new WaitForSecondsRealtime(retryDelay * attempt);
            }

            StatusChanged?.Invoke(lastError);
            ContentFailed?.Invoke(label);
            completed?.Invoke(false, lastError);
        }

        /// <summary>
        /// Checks both the configured Unity AssetBundle cache quota and, on Android,
        /// physical free bytes on the exact active cache volume. Cache quota alone
        /// does not prove that the underlying filesystem has sufficient space.
        /// </summary>
        private bool HasCacheCapacity(long downloadBytes, out string error)
        {
            error = null;
            if (!Caching.ready)
            {
                error = "Storage check unavailable: Unity AssetBundle caching is not ready.";
                return false;
            }

            Cache cache = Caching.currentCacheForWriting;
            if (!cache.valid || !cache.ready || cache.readOnly || cache.spaceFree < 0 ||
                string.IsNullOrWhiteSpace(cache.path))
            {
                error = "Storage check unavailable: the active Addressables cache is invalid, read-only, unready, or has unknown capacity/path.";
                return false;
            }

            long reserve = Math.Max(0L, minimumCacheHeadroomBytes);
            long required = downloadBytes > long.MaxValue - reserve ? long.MaxValue : downloadBytes + reserve;
            if (cache.spaceFree < required)
            {
                error = "Insufficient Addressables cache quota at " + cache.path + ". Required " + required + " bytes including safety headroom; available " + cache.spaceFree + " bytes.";
                return false;
            }

#if UNITY_ANDROID && !UNITY_EDITOR
            try
            {
                using (var statFs = new AndroidJavaObject("android.os.StatFs", cache.path))
                {
                    long physicalAvailableBytes = statFs.Call<long>("getAvailableBytes");
                    if (physicalAvailableBytes < required)
                    {
                        error = "Insufficient physical storage on the Addressables cache volume at " + cache.path + ". Required " + required + " bytes including safety headroom; available " + physicalAvailableBytes + " bytes.";
                        return false;
                    }
                }
            }
            catch (Exception exception)
            {
                error = "Storage check unavailable for the active Addressables cache volume at " + cache.path + ": " + exception.Message;
                return false;
            }
#endif
            return true;
        }

        private IEnumerator PreloadRoutine(Action<bool, string> completed)
        {
            bool ok = true;
            string error = null;
            foreach (string label in preloadLabels)
            {
                if (string.IsNullOrWhiteSpace(label)) continue;
                bool itemOk = false;
                string itemError = null;
                yield return EnsureContentSharedRoutine(label.Trim(), (success, message) =>
                {
                    itemOk = success;
                    itemError = message;
                });
                if (!itemOk)
                {
                    ok = false;
                    error = itemError;
                    break;
                }
            }
            completed?.Invoke(ok, error);
        }
    }
}