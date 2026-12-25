(() => {
  const $ = id => document.getElementById(id);

  const emailEl = $('email');
  const passwordEl = $('password');
  const loginBtn = $('loginBtn');
  const tokenEl = $('token');
  const authStatusEl = $('authStatus');

  const candidateSelectEl = $('candidateSelect');
  const candidateIdEl = $('candidateId');
  const chunkSizeEl = $('chunkSize');
  const concurrencyEl = $('concurrency');
  const uploadModeEl = $('uploadMode');

  const dropzoneEl = $('dropzone');
  const videoFileEl = $('videoFile');
  const fileInfoEl = $('fileInfo');
  const uploadBtn = $('uploadBtn');
  const cancelBtn = $('cancelBtn');

  const progressFillEl = $('progressFill');
  const progressTextEl = $('progressText');
  const speedTextEl = $('speedText');
  const uploadStatusEl = $('uploadStatus');
  const resultBoxEl = $('resultBox');
  const videoUrlInputEl = $('videoUrlInput');
  const copyUrlBtn = $('copyUrlBtn');
  const videoPreviewEl = $('videoPreview');

  const TOKEN_KEY = 'c360_upload_token';
  let selectedFile = null;
  let activeController = null;
  let lastUploadId = null;

  const setStatus = (el, type, msg) => {
    el.className = `status show ${type}`;
    el.textContent = msg;
  };

  const clearStatus = el => {
    el.className = 'status';
    el.textContent = '';
  };

  const formatBytes = bytes => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const loadCandidates = async token => {
    if (!token) return;
    try {
      const res = await fetch('/api/candidates/view?limit=100', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok || !json.success) return;

      candidateSelectEl.innerHTML = '<option value="">-- No candidate (return video URL only) --</option>';
      (json.data || []).forEach(c => {
        const opt = document.createElement('option');
        opt.value = String(c.id);
        opt.textContent = `#${c.id} - ${c.full_name} (${c.candidate_code || ''})`;
        candidateSelectEl.appendChild(opt);
      });
    } catch {
      // ignore background list fetch failure
    }
  };

  const savedToken = localStorage.getItem(TOKEN_KEY) || '';
  if (savedToken) {
    tokenEl.value = savedToken;
    loadCandidates(savedToken);
  }

  tokenEl.addEventListener('change', () => {
    const val = tokenEl.value.trim();
    localStorage.setItem(TOKEN_KEY, val);
    loadCandidates(val);
  });

  candidateSelectEl.addEventListener('change', () => {
    candidateIdEl.value = candidateSelectEl.value;
  });

  loginBtn.addEventListener('click', async () => {
    clearStatus(authStatusEl);
    const email = emailEl.value.trim();
    const password = passwordEl.value;
    if (!email || !password) {
      setStatus(authStatusEl, 'err', 'Enter email and password.');
      return;
    }

    loginBtn.disabled = true;
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (!res.ok || !json.token) {
        throw new Error(json.message || 'Login failed');
      }
      tokenEl.value = json.token;
      localStorage.setItem(TOKEN_KEY, json.token);
      setStatus(authStatusEl, 'ok', `Logged in as ${json.user?.name || email}`);
      await loadCandidates(json.token);
    } catch (err) {
      setStatus(authStatusEl, 'err', err.message);
    } finally {
      loginBtn.disabled = false;
    }
  });

  const setSelectedFile = file => {
    selectedFile = file || null;
    lastUploadId = null;
    if (selectedFile) {
      fileInfoEl.textContent = `${selectedFile.name} (${formatBytes(selectedFile.size)})`;
    } else {
      fileInfoEl.textContent = 'No file selected';
    }
  };

  dropzoneEl.addEventListener('click', () => videoFileEl.click());
  videoFileEl.addEventListener('change', () => setSelectedFile(videoFileEl.files?.[0]));

  dropzoneEl.addEventListener('dragover', e => {
    e.preventDefault();
    dropzoneEl.classList.add('dragover');
  });
  dropzoneEl.addEventListener('dragleave', () => dropzoneEl.classList.remove('dragover'));
  dropzoneEl.addEventListener('drop', e => {
    e.preventDefault();
    dropzoneEl.classList.remove('dragover');
    if (e.dataTransfer?.files?.[0]) {
      setSelectedFile(e.dataTransfer.files[0]);
    }
  });

  copyUrlBtn.addEventListener('click', async () => {
    if (!videoUrlInputEl.value) return;
    try {
      await navigator.clipboard.writeText(videoUrlInputEl.value);
      copyUrlBtn.textContent = 'Copied!';
      setTimeout(() => { copyUrlBtn.textContent = 'Copy'; }, 1500);
    } catch {
      videoUrlInputEl.select();
    }
  });

  cancelBtn.addEventListener('click', () => {
    if (activeController) {
      activeController.abort();
    }
  });

  uploadBtn.addEventListener('click', async () => {
    clearStatus(uploadStatusEl);
    resultBoxEl.classList.remove('show');

    const token = tokenEl.value.trim();
    if (!token) {
      setStatus(uploadStatusEl, 'err', 'Please login or paste a Bearer token first.');
      return;
    }
    if (!selectedFile) {
      setStatus(uploadStatusEl, 'err', 'Please select a video file first.');
      return;
    }

    const chunkSize = Number(chunkSizeEl.value) || 262144;
    const concurrency = Number(concurrencyEl.value) || 4;
    const mode = uploadModeEl.value;
    const candidateId = candidateIdEl.value.trim();
    const totalChunks = Math.max(1, Math.ceil(selectedFile.size / chunkSize));

    if (!lastUploadId) {
      lastUploadId = `vid_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    }
    const uploadId = lastUploadId;

    activeController = new AbortController();
    uploadBtn.disabled = true;
    cancelBtn.disabled = false;

    const startTime = performance.now();
    let pendingIndices = Array.from({ length: totalChunks }, (_, idx) => idx);
    let uploadedChunksCount = 0;
    let uploadedBytes = 0;

    try {
      // Resume check if retrying same file/uploadId
      const statusRes = await fetch(
        `/api/candidates/upload-video/status?upload_id=${encodeURIComponent(uploadId)}&total_chunks=${totalChunks}`,
        { headers: { Authorization: `Bearer ${token}` }, signal: activeController.signal },
      );
      if (statusRes.ok) {
        const statusJson = await statusRes.json();
        const missing = statusJson.data?.missing_chunks;
        if (Array.isArray(missing) && missing.length > 0 && missing.length < totalChunks) {
          pendingIndices = missing;
          uploadedChunksCount = totalChunks - missing.length;
          uploadedBytes = uploadedChunksCount * chunkSize;
        }
      }

      const updateProgress = () => {
        const pct = Math.min(100, Math.round((uploadedChunksCount / totalChunks) * 100));
        const elapsedSec = Math.max(0.05, (performance.now() - startTime) / 1000);
        const speedBytes = uploadedBytes / elapsedSec;
        progressFillEl.style.width = `${pct}%`;
        progressTextEl.textContent = `${pct}% (${uploadedChunksCount} / ${totalChunks} chunks)`;
        speedTextEl.textContent = `${formatBytes(speedBytes)}/s • ${elapsedSec.toFixed(1)}s`;
      };
      updateProgress();

      const baseEndpoint = candidateId
        ? `/api/candidates/${encodeURIComponent(candidateId)}/upload-video/chunk`
        : '/api/candidates/upload-video/chunk';

      let completedData = null;
      let cursor = 0;

      const worker = async () => {
        while (cursor < pendingIndices.length) {
          const i = pendingIndices[cursor++];
          const start = i * chunkSize;
          const end = Math.min(selectedFile.size, start + chunkSize);
          const slice = selectedFile.slice(start, end);

          const sendChunk = async () => {
            let res;
            if (mode === 'binary') {
              const params = new URLSearchParams({
                upload_id: uploadId,
                chunk_index: String(i),
                total_chunks: String(totalChunks),
                filename: selectedFile.name || 'consent.mp4',
              });
              res = await fetch(`${baseEndpoint}?${params.toString()}`, {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${token}`,
                  'Content-Type': 'application/octet-stream',
                },
                body: slice,
                signal: activeController.signal,
              });
            } else {
              const fd = new FormData();
              fd.append('upload_id', uploadId);
              fd.append('chunk_index', String(i));
              fd.append('total_chunks', String(totalChunks));
              fd.append('filename', selectedFile.name || 'consent.mp4');
              fd.append('chunk', slice, selectedFile.name || 'consent.mp4');
              res = await fetch(baseEndpoint, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
                body: fd,
                signal: activeController.signal,
              });
            }

            const json = await res.json();
            if (!res.ok || !json.success) {
              const err = new Error(json.message || `Chunk ${i} failed (${res.status})`);
              err.status = res.status;
              throw err;
            }
            return json;
          };

          let json;
          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              json = await sendChunk();
              break;
            } catch (err) {
              if (err.name === 'AbortError' || (err.status && err.status < 500) || attempt === 2) {
                throw err;
              }
              await new Promise(r => setTimeout(r, 300 * (attempt + 1)));
            }
          }

          uploadedChunksCount += 1;
          uploadedBytes += (end - start);
          updateProgress();

          if (json.data?.completed) {
            completedData = json.data;
          }
        }
      };

      const workerCount = Math.min(concurrency, pendingIndices.length);
      await Promise.all(Array.from({ length: workerCount }, worker));

      if (!completedData) {
        const compRes = await fetch('/api/candidates/upload-video/complete', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            upload_id: uploadId,
            total_chunks: totalChunks,
            filename: selectedFile.name || 'consent.mp4',
            candidate_id: candidateId || undefined,
          }),
          signal: activeController.signal,
        });
        const compJson = await compRes.json();
        if (!compRes.ok || !compJson.success) {
          throw new Error(compJson.message || 'Failed to finalize upload');
        }
        completedData = compJson.data;
      }

      lastUploadId = null;
      const elapsed = ((performance.now() - startTime) / 1000).toFixed(2);
      setStatus(
        uploadStatusEl,
        'ok',
        `Upload complete in ${elapsed}s (${formatBytes(completedData.size || selectedFile.size)})`,
      );
      videoUrlInputEl.value = completedData.consent_video_url;
      videoPreviewEl.src = completedData.consent_video_url;
      resultBoxEl.classList.add('show');
    } catch (err) {
      if (err.name === 'AbortError') {
        setStatus(uploadStatusEl, 'info', 'Upload paused/cancelled. Click Upload Video to resume missing chunks.');
      } else {
        setStatus(uploadStatusEl, 'err', `${err.message} — click Upload Video to retry missing chunks.`);
      }
    } finally {
      activeController = null;
      uploadBtn.disabled = false;
      cancelBtn.disabled = true;
    }
  });
})();
