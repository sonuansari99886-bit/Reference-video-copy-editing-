import type { MediaAsset, MediaSource } from '../engine/types';
import { apiUrl, isStandaloneCapacitorWithoutBackend } from './api';
import { inspectLocalMediaFile } from './localMedia';

export type ChunkUploadState = 'queued' | 'uploading' | 'paused' | 'completed' | 'failed' | 'cancelled';

export interface ChunkUploadRecord {
  id: string;
  uploadId?: string;
  fileName: string;
  totalSize: number;
  mimeType: string;
  source: MediaSource;
  chunkSize: number;
  totalChunks: number;
  uploadedChunks: number;
  bytesUploaded: number;
  progress: number; // 0..100
  status: ChunkUploadState;
  error?: string;
  asset?: MediaAsset;
  updatedAt: string;
}

const QUEUE_STORAGE_KEY = 'referencecut_upload_queue_v1';
const DEFAULT_CHUNK_SIZE = 2 * 1024 * 1024; // 2MB mobile-safe resumable chunks

type Listener = (records: ChunkUploadRecord[]) => void;

class ChunkedUploadManager {
  private records = new Map<string, ChunkUploadRecord>();
  private files = new Map<string, File>();
  private controllers = new Map<string, AbortController>();
  private pausedIds = new Set<string>();
  private listeners = new Set<Listener>();

  constructor() {
    this.restoreFromStorage();
  }

  private restoreFromStorage() {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as ChunkUploadRecord[];
      if (Array.isArray(parsed)) {
        for (const rec of parsed) {
          const restored: ChunkUploadRecord =
            rec.status === 'uploading' || rec.status === 'queued'
              ? { ...rec, status: 'paused', error: 'Paused after page reload. Reselect file to resume.' }
              : rec;
          this.records.set(restored.id, restored);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

  private persist() {
    if (typeof window === 'undefined') return;
    try {
      const list = Array.from(this.records.values()).slice(0, 30);
      localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Ignore quota errors
    }
    this.emit();
  }

  private emit() {
    const list = this.getRecords();
    for (const cb of this.listeners) cb(list);
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getRecords());
    return () => {
      this.listeners.delete(listener);
    };
  }

  getRecords(): ChunkUploadRecord[] {
    return Array.from(this.records.values()).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
  }

  async enqueueAndUpload(
    file: File,
    source: MediaSource = 'upload',
    onProgress?: (record: ChunkUploadRecord) => void,
  ): Promise<MediaAsset> {
    const id = `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const chunkSize = file.size > 40 * 1024 * 1024 ? 4 * 1024 * 1024 : DEFAULT_CHUNK_SIZE;
    const totalChunks = Math.max(1, Math.ceil(file.size / chunkSize));

    const record: ChunkUploadRecord = {
      id,
      fileName: file.name,
      totalSize: file.size,
      mimeType: file.type || 'application/octet-stream',
      source,
      chunkSize,
      totalChunks,
      uploadedChunks: 0,
      bytesUploaded: 0,
      progress: 0,
      status: 'uploading',
      updatedAt: new Date().toISOString(),
    };

    this.files.set(id, file);
    this.records.set(id, record);
    this.pausedIds.delete(id);
    this.persist();
    onProgress?.(record);

    return this.runUpload(id, onProgress);
  }

  private updateRecord(id: string, patch: Partial<ChunkUploadRecord>, onProgress?: (r: ChunkUploadRecord) => void) {
    const prev = this.records.get(id);
    if (!prev) return;
    const next: ChunkUploadRecord = {
      ...prev,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    this.records.set(id, next);
    this.persist();
    onProgress?.(next);
  }

  private async runUpload(id: string, onProgress?: (r: ChunkUploadRecord) => void): Promise<MediaAsset> {
    const rec = this.records.get(id);
    const file = this.files.get(id);
    if (!rec || !file) {
      throw new Error('File handle unavailable. Reselect the file to upload.');
    }

    // Standalone Capacitor APK without connected backend uses on-device blob inspection
    if (isStandaloneCapacitorWithoutBackend()) {
      const asset = await inspectLocalMediaFile(file, file.name, rec.source);
      this.updateRecord(
        id,
        {
          status: 'completed',
          uploadedChunks: rec.totalChunks,
          bytesUploaded: file.size,
          progress: 100,
          asset,
        },
        onProgress,
      );
      return asset;
    }

    const controller = new AbortController();
    this.controllers.set(id, controller);

    try {
      let uploadId = rec.uploadId;
      let receivedSet = new Set<number>();

      if (uploadId) {
        const statusRes = await fetch(apiUrl(`/api/uploads/status/${encodeURIComponent(uploadId)}`), {
          signal: controller.signal,
        }).catch(() => null);
        if (statusRes && statusRes.ok) {
          const meta = (await statusRes.json()) as { receivedChunks?: number[] };
          for (const idx of meta.receivedChunks || []) receivedSet.add(idx);
        } else {
          uploadId = undefined;
        }
      }

      if (!uploadId) {
        const initRes = await fetch(apiUrl('/api/uploads/init'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            fileName: file.name,
            totalSize: file.size,
            mimeType: file.type || 'application/octet-stream',
            chunkSize: rec.chunkSize,
            source: rec.source,
          }),
        });
        const initData = (await initRes.json()) as {
          uploadId?: string;
          chunkSize?: number;
          totalChunks?: number;
          error?: string;
        };
        if (!initRes.ok || !initData.uploadId) {
          throw new Error(initData.error || 'Could not initialize chunked upload.');
        }
        uploadId = initData.uploadId;
        this.updateRecord(
          id,
          {
            uploadId,
            chunkSize: initData.chunkSize || rec.chunkSize,
            totalChunks: initData.totalChunks || rec.totalChunks,
            status: 'uploading',
            error: undefined,
          },
          onProgress,
        );
      }

      const activeRec = this.records.get(id)!;
      const chunkSize = activeRec.chunkSize;
      const totalChunks = activeRec.totalChunks;

      for (let idx = 0; idx < totalChunks; idx++) {
        if (this.pausedIds.has(id)) {
          this.updateRecord(id, { status: 'paused' }, onProgress);
          throw new Error('Upload paused by user.');
        }
        if (receivedSet.has(idx)) continue;

        const start = idx * chunkSize;
        const end = Math.min(file.size, start + chunkSize);
        const slice = file.slice(start, end);

        let sent = false;
        let lastErr: Error | null = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          if (this.pausedIds.has(id)) break;
          try {
            const putRes = await fetch(
              apiUrl(`/api/uploads/chunk/${encodeURIComponent(uploadId)}/${idx}`),
              {
                method: 'PUT',
                headers: { 'Content-Type': 'application/octet-stream' },
                body: slice,
                signal: controller.signal,
              },
            );
            if (!putRes.ok) {
              const errJson = (await putRes.json().catch(() => ({}))) as { error?: string };
              throw new Error(errJson.error || `Chunk ${idx + 1} failed (${putRes.status})`);
            }
            sent = true;
            break;
          } catch (err) {
            if (controller.signal.aborted || this.pausedIds.has(id)) {
              throw err instanceof Error ? err : new Error('Paused');
            }
            lastErr = err instanceof Error ? err : new Error('Network chunk failure');
            await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
          }
        }

        if (this.pausedIds.has(id)) {
          this.updateRecord(id, { status: 'paused' }, onProgress);
          throw new Error('Upload paused by user.');
        }
        if (!sent) {
          throw lastErr || new Error(`Chunk ${idx + 1} failed after retries.`);
        }

        receivedSet.add(idx);
        const uploadedChunks = receivedSet.size;
        const bytesUploaded = Math.min(file.size, uploadedChunks * chunkSize);
        const progress = Math.min(96, Math.round((uploadedChunks / totalChunks) * 95));
        this.updateRecord(
          id,
          { uploadedChunks, bytesUploaded, progress, status: 'uploading' },
          onProgress,
        );
      }

      const completeRes = await fetch(apiUrl(`/api/uploads/complete/${encodeURIComponent(uploadId)}`), {
        method: 'POST',
        signal: controller.signal,
      });
      const completeData = (await completeRes.json()) as { asset?: MediaAsset; error?: string };
      if (!completeRes.ok || !completeData.asset) {
        throw new Error(completeData.error || 'Failed to finalize uploaded file.');
      }

      const finalAsset: MediaAsset = {
        ...completeData.asset,
        url: apiUrl(completeData.asset.url),
        thumbnailUrl: completeData.asset.thumbnailUrl
          ? apiUrl(completeData.asset.thumbnailUrl)
          : completeData.asset.thumbnailUrl,
      };

      this.updateRecord(
        id,
        {
          status: 'completed',
          uploadedChunks: totalChunks,
          bytesUploaded: file.size,
          progress: 100,
          asset: finalAsset,
          error: undefined,
        },
        onProgress,
      );
      this.files.delete(id);
      return finalAsset;
    } catch (err) {
      if (this.pausedIds.has(id)) {
        this.updateRecord(id, { status: 'paused', error: undefined }, onProgress);
      } else if (this.records.get(id)?.status !== 'cancelled') {
        const msg = err instanceof Error ? err.message : 'Upload failed';
        this.updateRecord(id, { status: 'failed', error: msg }, onProgress);
      }
      throw err;
    } finally {
      this.controllers.delete(id);
    }
  }

  pause(id: string) {
    this.pausedIds.add(id);
    this.controllers.get(id)?.abort();
    this.updateRecord(id, { status: 'paused' });
  }

  async resume(id: string, fallbackFile?: File): Promise<MediaAsset | null> {
    if (fallbackFile) this.files.set(id, fallbackFile);
    if (!this.files.has(id)) {
      this.updateRecord(id, {
        status: 'failed',
        error: 'Reselect file from device to resume from last uploaded chunk.',
      });
      return null;
    }
    this.pausedIds.delete(id);
    this.updateRecord(id, { status: 'uploading', error: undefined });
    return this.runUpload(id);
  }

  async cancel(id: string) {
    const rec = this.records.get(id);
    this.pausedIds.delete(id);
    this.controllers.get(id)?.abort();
    this.files.delete(id);
    this.updateRecord(id, { status: 'cancelled' });
    if (rec?.uploadId && !isStandaloneCapacitorWithoutBackend()) {
      await fetch(apiUrl(`/api/uploads/${encodeURIComponent(rec.uploadId)}`), { method: 'DELETE' }).catch(
        () => undefined,
      );
    }
    this.records.delete(id);
    this.persist();
  }

  clearCompleted() {
    for (const [id, rec] of this.records.entries()) {
      if (rec.status === 'completed' || rec.status === 'cancelled') {
        this.records.delete(id);
      }
    }
    this.persist();
  }
}

export const chunkedUploadManager = new ChunkedUploadManager();
