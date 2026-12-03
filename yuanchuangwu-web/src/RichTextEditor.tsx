import { useEffect, useRef, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import { prepareImageFile, uploadFile } from './media'

export function RichTextEditor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const editor = useEditor({
    extensions: [StarterKit, Image],
    content: value,
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
  })
  useEffect(() => { if (editor && editor.getHTML() !== value) editor.commands.setContent(value || '') }, [editor, value])
  if (!editor) return null
  const insertImage = async (file?: File) => {
    if (!file) return
    setError('')
    try {
      const { url } = await uploadFile(await prepareImageFile(file))
      editor.chain().focus().setImage({ src: url }).run()
    } catch (e) { setError((e as Error).message || '图片上传失败') }
  }
  return <div className="rich-editor">
    <div className="rich-toolbar">
      <button type="button" className={editor.isActive('bold') ? 'active' : ''} onClick={() => editor.chain().focus().toggleBold().run()}>B</button>
      <button type="button" className={editor.isActive('italic') ? 'active' : ''} onClick={() => editor.chain().focus().toggleItalic().run()}>I</button>
      <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>H2</button>
      <button type="button" onClick={() => editor.chain().focus().toggleBulletList().run()}>列表</button>
      <button type="button" onClick={() => editor.chain().focus().toggleBlockquote().run()}>引用</button>
      <button type="button" onClick={() => fileRef.current?.click()}>插图</button>
      <button type="button" onClick={() => editor.chain().focus().undo().run()}>撤销</button>
      <button type="button" onClick={() => editor.chain().focus().redo().run()}>重做</button>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { void insertImage(e.target.files?.[0]); e.target.value = '' }} />
    </div>
    {error && <p className="form-error">{error}</p>}
    <EditorContent editor={editor} />
  </div>
}
