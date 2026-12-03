import { useEffect, useState } from 'react'
import Cropper, { type Area } from 'react-easy-crop'
import { RotateCcw, X } from 'lucide-react'
import imageCompression from 'browser-image-compression'
import 'react-easy-crop/react-easy-crop.css'

const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const image = new Image()
  image.onload = () => resolve(image)
  image.onerror = () => reject(new Error('无法读取图片'))
  image.src = src
})

const rotatedSize = (width: number, height: number, rotation: number) => {
  const radians = rotation * Math.PI / 180
  return {
    width: Math.abs(Math.cos(radians) * width) + Math.abs(Math.sin(radians) * height),
    height: Math.abs(Math.sin(radians) * width) + Math.abs(Math.cos(radians) * height),
  }
}

async function createCroppedFile(src: string, area: Area, rotation: number, name: string) {
  const image = await loadImage(src)
  const bounds = rotatedSize(image.naturalWidth, image.naturalHeight, rotation)
  const sourceCanvas = document.createElement('canvas')
  sourceCanvas.width = Math.ceil(bounds.width)
  sourceCanvas.height = Math.ceil(bounds.height)
  const context = sourceCanvas.getContext('2d')
  if (!context) throw new Error('浏览器无法处理该图片')
  context.translate(sourceCanvas.width / 2, sourceCanvas.height / 2)
  context.rotate(rotation * Math.PI / 180)
  context.translate(-image.naturalWidth / 2, -image.naturalHeight / 2)
  context.drawImage(image, 0, 0)

  const outputSize = Math.min(1800, Math.max(600, Math.round(Math.min(area.width, area.height))))
  const output = document.createElement('canvas')
  output.width = outputSize
  output.height = outputSize
  const outputContext = output.getContext('2d')
  if (!outputContext) throw new Error('浏览器无法处理该图片')
  outputContext.drawImage(sourceCanvas, area.x, area.y, area.width, area.height, 0, 0, outputSize, outputSize)
  const blob = await new Promise<Blob | null>(resolve => output.toBlob(resolve, 'image/jpeg', 0.9))
  if (!blob) throw new Error('图片裁剪失败')
  const cropped = new File([blob], name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
  return imageCompression(cropped, { maxSizeMB: 9.5, maxWidthOrHeight: 1800, useWebWorker: true })
}

export function CropDialog({ file, onCancel, onConfirm }: { file: File; onCancel: () => void; onConfirm: (file: File) => Promise<void> }) {
  const [src, setSrc] = useState('')
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [rotation, setRotation] = useState(0)
  const [area, setArea] = useState<Area | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const url = URL.createObjectURL(file)
    setSrc(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const confirm = async () => {
    if (!area || !src) return
    setSaving(true)
    setError('')
    try { await onConfirm(await createCroppedFile(src, area, rotation, file.name)) }
    catch (reason) { setError((reason as Error).message || '裁剪失败') }
    finally { setSaving(false) }
  }

  return <div className="crop-overlay" role="dialog" aria-modal="true" aria-label="裁剪作品封面">
    <div className="crop-dialog">
      <header><div><strong>裁剪作品封面</strong><span>拖动图片并调整缩放，输出固定为 1:1</span></div><button type="button" onClick={onCancel} aria-label="关闭"><X/></button></header>
      <div className="crop-workspace">{src && <Cropper image={src} crop={crop} zoom={zoom} rotation={rotation} aspect={1} onCropChange={setCrop} onZoomChange={setZoom} onRotationChange={setRotation} onCropComplete={(_percent, pixels) => setArea(pixels)} />}</div>
      <div className="crop-controls">
        <label>缩放<input type="range" min="1" max="3" step="0.01" value={zoom} onChange={event => setZoom(Number(event.target.value))}/></label>
        <button type="button" className="outline-action" onClick={() => setRotation(value => (value + 90) % 360)}><RotateCcw size={17}/>旋转</button>
      </div>
      {error && <p className="form-error">{error}</p>}
      <footer><button type="button" className="outline-action" onClick={onCancel}>取消</button><button type="button" className="solid-action" disabled={saving || !area} onClick={confirm}>{saving ? '处理中...' : '确认并上传'}</button></footer>
    </div>
  </div>
}
