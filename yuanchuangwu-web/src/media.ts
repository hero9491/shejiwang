import imageCompression from 'browser-image-compression'
import { API_URL } from './api'

export type UploadResult = { url: string; name: string; size: number; originalSize: number; compressed: boolean }
type VideoJobResult = { jobId: number; status: 'queued' | 'running' | 'completed' | 'failed'; progress: number; error?: string; url?: string; size?: number; originalSize?: number; compressed?: boolean; name?: string }

export async function prepareImageFile(file: File) {
  if (!file.type.startsWith('image/')) throw new Error('请选择图片文件')
  if (file.size <= 10 * 1024 * 1024) return file
  return imageCompression(file, { maxSizeMB: 9.5, maxWidthOrHeight: 4096, useWebWorker: true, preserveExif: false })
}

const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const timer = window.setTimeout(resolve, ms)
  signal?.addEventListener('abort', () => { window.clearTimeout(timer); reject(new DOMException('已取消上传', 'AbortError')) }, { once: true })
})

async function waitForVideoJob(job: VideoJobResult, token: string | null, options: { signal?: AbortSignal; onProcessing?: (progress: number) => void }) {
  const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {}
  try {
    while (true) {
      if (options.signal?.aborted) throw new DOMException('已取消上传', 'AbortError')
      await wait(1500, options.signal)
      const response = await fetch(`${API_URL}/uploads/jobs/${job.jobId}`, { headers, signal: options.signal })
      const current = await response.json() as VideoJobResult & { message?: string }
      if (!response.ok) throw new Error(current.message || '无法查询视频压缩进度')
      options.onProcessing?.(current.progress || 0)
      if (current.status === 'failed') throw new Error(current.error || '视频压缩失败')
      if (current.status === 'completed' && current.url) return { ...current, name: job.name } as UploadResult
    }
  } catch (error) {
    if (options.signal?.aborted) {
      await fetch(`${API_URL}/uploads/jobs/${job.jobId}`, { method: 'DELETE', headers }).catch(() => {})
      throw new DOMException('已取消上传', 'AbortError')
    }
    throw error
  }
}

export function uploadFile(file: File, options: { signal?: AbortSignal; onProgress?: (progress: number) => void; onProcessing?: (progress: number) => void; videoMode?: 'original' | 'smooth' } = {}) {
  return new Promise<UploadResult | VideoJobResult>((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('POST', `${API_URL}/uploads`)
    request.timeout = 30 * 60 * 1000
    const token = localStorage.getItem('ycw-token')
    if (token) request.setRequestHeader('Authorization', `Bearer ${token}`)
    request.upload.onprogress = event => {
      if (event.lengthComputable) options.onProgress?.(Math.min(100, Math.round(event.loaded / event.total * 100)))
    }
    request.onload = () => {
      let data: Partial<UploadResult & VideoJobResult> & { message?: string } = {}
      try { data = JSON.parse(request.responseText || '{}') } catch { /* use the status fallback below */ }
      if (request.status >= 200 && request.status < 300) resolve(data as UploadResult | VideoJobResult)
      else reject(new Error(data.message || '上传失败'))
    }
    request.onerror = () => reject(new Error('网络异常，上传失败'))
    request.ontimeout = () => reject(new Error('上传或压缩超时，请重试'))
    request.onabort = () => reject(new DOMException('已取消上传', 'AbortError'))
    options.signal?.addEventListener('abort', () => request.abort(), { once: true })
    const body = new FormData()
    body.append('file', file)
    if (options.videoMode) body.append('videoMode', options.videoMode)
    request.send(body)
  }).then(result => 'jobId' in result ? waitForVideoJob(result, localStorage.getItem('ycw-token'), options) : result)
}
