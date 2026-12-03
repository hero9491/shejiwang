import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, BarChart3, Bookmark, Check, Copy, Edit3, Heart, LogOut, Menu, Plus, Search, Trash2, Upload, UserRound, X } from 'lucide-react'
import { api, type Article, type Bounty, type User, type Work } from './api'
import { useAuth } from './AuthContext'
import { RichTextEditor } from './RichTextEditor'
import { CropDialog } from './CropDialog'
import { prepareImageFile, uploadFile } from './media'

const workCategories = ['全部', 'AI 工具', '效率工具', '桌面应用', '小程序', '其他']
const bountyCategories = ['全部', '应用开发', '小程序开发', 'UI 设计', '其他']
const articleCategories = ['全部', '软著', '备案', '补贴政策']
function useCategories(type: 'work'|'bounty'|'article', fallback: string[]) { const [items,setItems]=useState(fallback); useEffect(()=>{api<{name:string}[]>(`/categories?type=${type}`).then(rows=>{if(rows.length)setItems(['全部',...rows.map(row=>row.name)])}).catch(()=>{})},[type]); return items }

export function SiteLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth(); const [open, setOpen] = useState(false)
  const links = [['/', '首页'], ['/works', '作品市集'], ['/bounties', '悬赏大厅'], ['/articles', '政策干货'], ['/account', '个人中心']]
  return <div className="site-page">
    <header className="site-header"><Link to="/" className="site-brand">源创坞</Link><nav className={open ? 'site-nav is-open' : 'site-nav'}>{links.map(([to,label]) => <NavLink key={to} to={to} onClick={() => setOpen(false)}>{label}</NavLink>)}</nav><div className="site-actions">{user ? <Link to="/account" className="account-link">{user.avatar ? <img src={user.avatar} /> : <UserRound size={18}/>}<span>{user.nickname}</span></Link> : <Link to="/login" className="account-link"><UserRound size={18}/>登录 / 注册</Link>}<button className="mobile-menu" onClick={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</button></div></header>
    <main>{children}</main><SiteFooter />
  </div>
}

function SiteFooter() { const [settings, setSettings] = useState<Record<string,string>>({}); const [copied, setCopied] = useState(false); useEffect(() => { api<any>('/home').then(v => setSettings(v.settings || {})).catch(() => {}) }, []); const copyWechat = async () => { await navigator.clipboard.writeText(settings.contactWechat); setCopied(true); setTimeout(() => setCopied(false), 2000) }; return <footer className="business-footer"><strong>源创坞</strong><p>{settings.disclaimer || '本平台仅提供信息展示服务，用户间合作与交易为自主行为，平台不承担任何责任'}</p><div><Link to="/privacy">隐私政策</Link>{settings.contactWechat ? <button type="button" className="link-button" onClick={copyWechat}>{copied ? '微信号已复制' : `联系我们：微信 ${settings.contactWechat}`}</button> : <span>联系我们：暂未配置</span>}{settings.icp && <span>{settings.icp}</span>}</div></footer> }

function PageTitle({ eyebrow, title, action }: { eyebrow: string; title: string; action?: ReactNode }) { return <div className="page-title"><div><span>{eyebrow}</span><h1>{title}</h1></div>{action}</div> }
function Empty({ text = '暂无数据' }: { text?: string }) { return <div className="empty-state">{text}</div> }
function ErrorText({ error }: { error: string }) { return error ? <p className="form-error">{error}</p> : null }
function Pagination({ page, total, onChange }: { page: number; total: number; onChange: (page: number) => void }) { const pages = Math.max(1, Math.ceil(total / 10)); if (pages <= 1) return null; return <nav className="pagination" aria-label="分页"><button disabled={page <= 1} onClick={() => onChange(page - 1)}>上一页</button><span>{page} / {pages}</span><button disabled={page >= pages} onClick={() => onChange(page + 1)}>下一页</button></nav> }

export function WorksPage() {
  const categories = useCategories('work', workCategories)
  const [data,setData] = useState<{items:Work[];total:number}>({items:[],total:0}); const [category,setCategory]=useState('全部'); const [sort,setSort]=useState('latest'); const [search,setSearch]=useState(''); const [page,setPage]=useState(1); const [error,setError]=useState('')
  useEffect(() => { api<any>(`/works?category=${encodeURIComponent(category)}&sort=${sort}&search=${encodeURIComponent(search)}&page=${page}`).then(setData).catch(e=>setError(e.message)) }, [category,sort,search,page])
  const filter = (setter: (value: string) => void, value: string) => { setter(value); setPage(1) }
  return <SiteLayout><section className="content-page"><PageTitle eyebrow="WORK MARKET" title="作品市集" action={<Link className="solid-action" to="/works/new"><Plus size={18}/>发布作品</Link>}/><div className="filter-bar"><div className="category-tabs">{categories.map(v=><button className={v===category?'active':''} onClick={()=>filter(setCategory,v)} key={v}>{v}</button>)}</div><label className="search-box"><Search size={17}/><input placeholder="搜索作品名称、简介" value={search} onChange={e=>filter(setSearch,e.target.value)}/></label><select value={sort} onChange={e=>filter(setSort,e.target.value)}><option value="latest">最新发布</option><option value="recommended">推荐</option><option value="hot">最热</option></select></div><ErrorText error={error}/>{data.items.length ? <div className="work-grid">{data.items.map(work=><Link to={`/works/${work.id}`} className="work-tile" key={work.id}><div className="work-cover"><img src={work.cover}/>{work.pinned&&<b>置顶</b>}</div><span>{work.category}</span><h2>{work.title}</h2><p>{work.summary}</p><small>{work.author?.nickname} · {work.views} 浏览</small></Link>)}</div>:<Empty/>}<Pagination page={page} total={data.total} onChange={setPage}/></section></SiteLayout>
}

export function WorkDetailPage() { const {id}=useParams(); const {user}=useAuth(); const [work,setWork]=useState<Work|null>(null); const [error,setError]=useState(''); const [notice,setNotice]=useState(''); const [review,setReview]=useState(''); useEffect(()=>{api<Work>(`/works/${id}`).then(setWork).catch(e=>setError(e.message))},[id]); const interaction=async(type:string)=>{if(!user)return setError('请先登录'); setError(''); await api(`/works/${id}/interaction`,{method:'POST',body:JSON.stringify({type})}); setWork(await api(`/works/${id}`))}; const contact=async(channel:'wechat'|'phone')=>{setError('');setNotice('');try{const result=await api<{value:string}>(`/works/${id}/contact`,{method:'POST',body:JSON.stringify({channel})});await navigator.clipboard.writeText(result.value);setNotice(`${channel==='wechat'?'微信号':'手机号'}已复制`)}catch(e){setError((e as Error).message)}}; const copyLink=async()=>{setError('');try{await navigator.clipboard.writeText(location.href);setNotice('链接已复制')}catch{setError('复制失败，请手动复制地址栏链接')}}; const submitReview=async(e:FormEvent)=>{e.preventDefault();await api(`/works/${id}/reviews`,{method:'POST',body:JSON.stringify({content:review})});setReview('');setWork(await api(`/works/${id}`))}; if(!work)return <SiteLayout><section className="content-page"><ErrorText error={error}/><Empty text={error?'作品加载失败':'正在加载...'}/></section></SiteLayout>; return <SiteLayout><article className="detail-page"><Link to="/works" className="back-link"><ArrowLeft/>返回作品市集</Link><div className="detail-hero"><img src={work.cover}/><div><span>{work.category}</span><h1>{work.title}</h1><p>{work.summary}</p><small>{work.author?.nickname} · {new Date(work.createdAt).toLocaleDateString()} · {work.views} 浏览</small><div className="detail-actions"><button className={work.liked?'active':''} onClick={()=>interaction('like')}><Heart/>点赞 {work.likes}</button><button className={work.favorited?'active':''} onClick={()=>interaction('favorite')}><Bookmark/>收藏 {work.favorites}</button><button onClick={copyLink}><Copy/>复制链接</button></div></div></div>{work.video&&<video className="work-video" controls playsInline src={work.video}/>}<div className="detail-body" dangerouslySetInnerHTML={{__html:work.content}}/>{work.screenshots?.length?<div className="screenshot-strip">{work.screenshots.map(src=><img src={src} key={src}/>)}</div>:null}<section className="contact-author"><h2>联系作者</h2><p>点击后复制联系方式，线下沟通合作细节。</p><div>{work.contactMethods?.wechat&&<button onClick={()=>contact('wechat')}><Copy/>复制微信号</button>}{work.contactMethods?.phone&&<button onClick={()=>contact('phone')}><Copy/>复制手机号</button>}</div>{notice&&<p className="form-notice">{notice}</p>}<ErrorText error={error}/></section><section className="review-section"><h2>用户评价</h2>{user&&<form onSubmit={submitReview}><textarea value={review} onChange={e=>setReview(e.target.value)} placeholder="写下你的评价" required/><button className="solid-action">提交评价</button></form>}{work.reviews?.map(item=><div className="review-row" key={item.id}><strong>{item.user.nickname}</strong><p>{item.content}</p><time>{new Date(item.createdAt).toLocaleString()}</time></div>)}</section></article></SiteLayout> }

export function BountiesPage() { const dynamicBountyCategories=useCategories('bounty',bountyCategories); const [data,setData]=useState<{items:Bounty[];total:number}>({items:[],total:0}),[category,setCategory]=useState('全部'),[sort,setSort]=useState('latest'),[search,setSearch]=useState(''),[page,setPage]=useState(1); useEffect(()=>{api<any>(`/bounties?category=${encodeURIComponent(category)}&sort=${sort}&search=${encodeURIComponent(search)}&page=${page}`).then(setData).catch(()=>setData({items:[],total:0}))},[category,sort,search,page]); const reset=(setter:(v:string)=>void,value:string)=>{setter(value);setPage(1)}; return <SiteLayout><section className="content-page"><PageTitle eyebrow="BOUNTY HALL" title="悬赏大厅" action={<Link className="solid-action" to="/bounties/new"><Plus/>发布悬赏</Link>}/><div className="filter-bar"><div className="category-tabs">{dynamicBountyCategories.map(v=><button className={v===category?'active':''} onClick={()=>reset(setCategory,v)} key={v}>{v}</button>)}</div><label className="search-box"><Search/><input value={search} onChange={e=>reset(setSearch,e.target.value)} placeholder="搜索悬赏"/></label><select value={sort} onChange={e=>reset(setSort,e.target.value)}><option value="latest">最新发布</option><option value="budget">预算从高到低</option></select></div><div className="list-rows">{data.items.map(item=><Link to={`/bounties/${item.id}`} key={item.id}><span>{item.category}</span><div><h2>{item.title}</h2><small>{item.publisher?.nickname} · {new Date(item.createdAt).toLocaleDateString()}</small></div><strong>¥ {Number(item.budget).toLocaleString()}</strong></Link>)}</div>{!data.items.length&&<Empty/>}<Pagination page={page} total={data.total} onChange={setPage}/></section></SiteLayout> }

export function BountyDetailPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const [item, setItem] = useState<Bounty | null>(null)
  const [loadError, setLoadError] = useState('')
  const [message, setMessage] = useState('')
  const [feedback, setFeedback] = useState('')
  useEffect(() => { api<Bounty>(`/bounties/${id}`).then(setItem).catch(e => setLoadError(e.message)) }, [id])
  const submitApplication = async (event: FormEvent) => {
    event.preventDefault()
    setFeedback('')
    if (!message.trim()) return setFeedback('请填写接单说明或联系方式')
    try {
      await api(`/bounties/${id}/applications`, { method: 'POST', body: JSON.stringify({ message: message.trim(), wechat: user?.wechat, phone: user?.phone }) })
      setMessage('')
      setFeedback('接单申请已提交')
    } catch (error) {
      setFeedback((error as Error).message || '提交失败，请稍后重试')
    }
  }
  if (!item) return <SiteLayout><section className="content-page"><Link to="/bounties" className="back-link"><ArrowLeft />返回悬赏大厅</Link><Empty text={loadError ? '悬赏不存在或已下架' : '正在加载...'} /></section></SiteLayout>
  return <SiteLayout><article className="detail-page narrow"><Link to="/bounties" className="back-link"><ArrowLeft />返回悬赏大厅</Link><span>{item.category}</span><h1>{item.title}</h1><div className="bounty-budget">预算 ¥ {Number(item.budget).toLocaleString()}</div><div className="detail-body" dangerouslySetInnerHTML={{ __html: item.content }} /><div className="contact-author"><h2>发布者联系方式</h2><p>微信：{item.wechat || '未填写'} 手机：{item.phone || '未填写'}</p></div>{!user && <Link className="solid-action" to="/login">登录后提交接单申请</Link>}{user && user.id !== item.publisherId && <form className="apply-form" onSubmit={submitApplication}><h2>提交接单申请</h2><textarea required value={message} onChange={event => setMessage(event.target.value)} placeholder="介绍你的经验或留下联系方式" /><ErrorText error={feedback} /><button className="solid-action">提交申请</button></form>}{user?.id === item.publisherId && <p className="form-error">不能申请自己发布的悬赏</p>}</article></SiteLayout>
}

export function ArticlesPage(){const dynamicArticleCategories=useCategories('article',articleCategories);const [items,setItems]=useState<Article[]>([]),[category,setCategory]=useState('全部'),[search,setSearch]=useState('');useEffect(()=>{api<Article[]>(`/articles?category=${category}&search=${search}`).then(setItems).catch(()=>setItems([]))},[category,search]);return <SiteLayout><section className="content-page"><PageTitle eyebrow="POLICY & GUIDE" title="政策干货"/><div className="filter-bar"><div className="category-tabs">{dynamicArticleCategories.map(v=><button key={v} className={v===category?'active':''} onClick={()=>setCategory(v)}>{v}</button>)}</div><label className="search-box"><Search/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="搜索文章"/></label></div><div className="article-list">{items.map(item=><Link to={`/articles/${item.id}`} key={item.id}><span>{item.category}</span><h2>{item.title}</h2><p>{item.summary}</p><time>{new Date(item.createdAt).toLocaleDateString()}</time></Link>)}</div>{!items.length&&<Empty/>}</section></SiteLayout>}
export function ArticleDetailPage(){const {id}=useParams();const [item,setItem]=useState<Article|null>(null);const [loadError,setLoadError]=useState('');useEffect(()=>{api<Article>(`/articles/${id}`).then(setItem).catch(e=>setLoadError(e.message))},[id]);return <SiteLayout>{item?<article className="detail-page narrow"><Link to="/articles" className="back-link"><ArrowLeft/>返回政策干货</Link><span>{item.category}</span><h1>{item.title}</h1><time>{new Date(item.createdAt).toLocaleDateString()}</time><div className="detail-body" dangerouslySetInnerHTML={{__html:item.content}}/>{item.attachments?.map(file=><a className="download-row" href={file.url} download key={file.url}>{file.name}</a>)}</article>:<section className="content-page"><Link to="/articles" className="back-link"><ArrowLeft/>返回政策干货</Link><Empty text={loadError?'文章不存在或已下架':'正在加载...'}/></section>}</SiteLayout>}

function AuthGate({children}:{children:ReactNode}){const {user,loading}=useAuth();if(loading)return <Empty text="正在加载..."/>;return user?<>{children}</>:<div className="auth-required"><h1>请先登录</h1><Link className="solid-action" to="/login">前往登录</Link></div>}
export function LoginPage(){const {login}=useAuth();const nav=useNavigate();const [mode,setMode]=useState<'login'|'register'>('login'),[username,setUsername]=useState(''),[password,setPassword]=useState(''),[nickname,setNickname]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');const submit=async(e:FormEvent)=>{e.preventDefault();setError('');setNotice('');try{if(mode==='register'){await api('/auth/register',{method:'POST',body:JSON.stringify({username,password,nickname})});setMode('login');setNotice('注册成功，请登录后等待管理员开通')}else{await login(username,password);nav('/account')}}catch(e){setError((e as Error).message)}};return <SiteLayout><section className="auth-page"><form onSubmit={submit}><span>ACCOUNT</span><h1>{mode==='login'?'登录源创坞':'注册账号'}</h1>{mode==='register'&&<input placeholder="昵称" value={nickname} onChange={e=>setNickname(e.target.value)} required/>}<input placeholder="账号" value={username} onChange={e=>setUsername(e.target.value)} required/><input type="password" placeholder="密码（至少 6 位）" value={password} onChange={e=>setPassword(e.target.value)} required/><ErrorText error={error}/>{notice&&<p className="form-notice">{notice}</p>}<button className="solid-action">{mode==='login'?'登录':'注册'}</button><button type="button" className="text-button" onClick={()=>{setMode(mode==='login'?'register':'login');setError('');setNotice('')}}>{mode==='login'?'没有账号？立即注册':'已有账号？返回登录'}</button></form></section></SiteLayout>}

export function AccountPage() {
  const { user, logout, refresh } = useAuth()
  const [data, setData] = useState<{works:Work[];bounties:Bounty[];favorites:Work[]}>({ works: [], bounties: [], favorites: [] })
  const [form, setForm] = useState<Partial<User>>({})
  const [trends, setTrends] = useState<Record<number,{date:string;views:number}[]>>({})
  const [contactWechat, setContactWechat] = useState('')
  const [copied, setCopied] = useState(false)
  const [profileMsg, setProfileMsg] = useState('')
  const [profileError, setProfileError] = useState('')
  const saveProfile = async (e: FormEvent) => { e.preventDefault(); setProfileMsg(''); setProfileError(''); try { await api('/auth/me', { method: 'PATCH', body: JSON.stringify(form) }); await refresh(); setProfileMsg('资料已保存') } catch (err) { setProfileError((err as Error).message) } }
  const load = async () => setData(await api('/me/content'))
  useEffect(() => { if (user) { setForm(user); void load() } }, [user])
  useEffect(() => { api<any>('/home').then(v => setContactWechat(v.settings?.contactWechat || '')).catch(() => {}) }, [])
  const copyPartyWechat = async () => { await navigator.clipboard.writeText(contactWechat); setCopied(true); setTimeout(() => setCopied(false), 2000) }
  const remove = async (kind: 'works'|'bounties', id: number) => { if (!window.confirm('确定删除吗？删除后无法恢复。')) return; await api(`/${kind}/${id}`, { method: 'DELETE' }); await load() }
  const showTrends = async (id: number) => setTrends({...trends,[id]:await api(`/me/works/${id}/trends`)})
  const statusText = (value:string) => ({pending:'待审核',published:'已上线',rejected:'已驳回',offline:'已下架'}[value] || value)
  return <SiteLayout><AuthGate><section className="account-page"><PageTitle eyebrow="PERSONAL CENTER" title="个人中心" action={<button className="outline-action" onClick={logout}><LogOut/>退出登录</button>}/>{user?.status==='pending'&&<div className="status-notice">账号正在等待管理员开通，当前可以浏览内容，暂不能发布。</div>}<div className="account-layout">
    <form className="profile-form" onSubmit={saveProfile}><h2>用户资料</h2>{form.avatar&&<img className="avatar-preview" src={form.avatar}/>}<label className="file-action"><Upload size={17}/>上传头像<input type="file" accept="image/*" onChange={async e=>{const file=e.target.files?.[0];if(file)try{setForm({...form,avatar:(await uploadFile(await prepareImageFile(file))).url})}catch(reason){setProfileError((reason as Error).message)}}}/></label><input value={form.nickname||''} onChange={e=>setForm({...form,nickname:e.target.value})} placeholder="昵称"/><input value={form.wechat||''} onChange={e=>setForm({...form,wechat:e.target.value})} placeholder="微信号"/><input value={form.phone||''} onChange={e=>setForm({...form,phone:e.target.value})} placeholder="手机号"/>{profileMsg&&<p className="form-notice">{profileMsg}</p>}<ErrorText error={profileError}/><button className="solid-action"><Check/>保存资料</button></form>
    <div className="account-content"><h2>我的作品</h2>{data.works.map(work=><div className="manage-block" key={work.id}><div className="manage-row"><Link to={`/works/${work.id}`}><strong>{work.title}</strong></Link><span>{statusText(work.status)}{work.rejectReason&&` · ${work.rejectReason}`}</span><div className="row-actions"><Link to={`/works/${work.id}/edit`} title="编辑"><Edit3/></Link><button title="浏览趋势" onClick={()=>showTrends(work.id)}><BarChart3/></button><button title="删除" onClick={()=>remove('works',work.id)}><Trash2/></button></div></div>{trends[work.id]&&<div className="trend-row">{trends[work.id].length?trends[work.id].map(item=><span key={item.date}>{item.date}<b>{item.views}</b></span>):<small>暂无浏览数据</small>}</div>}</div>)}{!data.works.length&&<Empty/>}
      <h2>我的悬赏</h2>{data.bounties.map(item=><div className="manage-row" key={item.id}><Link to={`/bounties/${item.id}`}><strong>{item.title}</strong></Link><span>{statusText(item.status)}{item.rejectReason&&` · ${item.rejectReason}`}</span><div className="row-actions"><Link to={`/bounties/${item.id}/edit`} title="编辑"><Edit3/></Link><button title="删除" onClick={()=>remove('bounties',item.id)}><Trash2/></button></div></div>)}{!data.bounties.length&&<Empty/>}
      <h2>我的收藏</h2>{data.favorites.map(work=><div className="manage-row" key={work.id}><Link to={`/works/${work.id}`}><strong>{work.title}</strong></Link><span>{work.category}</span><div className="row-actions"><button onClick={async()=>{await api(`/works/${work.id}/interaction`,{method:'POST',body:JSON.stringify({type:'favorite'})});await load()}}>取消收藏</button></div></div>)}{!data.favorites.length&&<Empty/>}
      <h2>联系甲方</h2>{contactWechat ? <p>甲方微信：<button type="button" className="link-button" onClick={copyPartyWechat}>{copied ? '已复制' : `${contactWechat}（点击复制）`}</button>，添加后在线下沟通合作。</p> : <p>甲方微信尚未配置，请稍后再试。</p>}</div>
  </div></section></AuthGate></SiteLayout>
}

export function PublishPage({ type }: { type: 'work' | 'bounty' }) {
  const nav = useNavigate()
  const categoryOptions = useCategories(type, type === 'work' ? workCategories : bountyCategories)
  const { id } = useParams()
  const [form, setForm] = useState<any>({ category: type === 'work' ? 'AI 工具' : '应用开发', screenshots: [] })
  const [error, setError] = useState('')
  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState('')
  const [uploadProgress, setUploadProgress] = useState(0)
  const [videoMode, setVideoMode] = useState<'original' | 'smooth'>('original')
  const uploadController = useRef<AbortController | null>(null)
  useEffect(() => { if (!id) return; api<{works:Work[];bounties:Bounty[]}>('/me/content').then(data => { const item = (type === 'work' ? data.works : data.bounties).find(value => value.id === Number(id)); if (item) setForm(item) }) }, [id, type])
  useEffect(() => () => uploadController.current?.abort(), [])
  const cancelUpload = () => { uploadController.current?.abort(); uploadController.current=null; setUploading(''); setUploadProgress(0) }
  const uploadMedia = async (file: File, label: string, compresses = false, mode?: 'original' | 'smooth') => {
    uploadController.current?.abort()
    const controller = new AbortController()
    uploadController.current = controller
    setUploadProgress(0)
    setUploading(`${label}上传中`)
    try {
      return await uploadFile(file, {
        videoMode: mode,
        signal: controller.signal,
        onProgress: progress => { setUploadProgress(progress); setUploading(progress === 100 && compresses ? `${label}已上传，等待服务器压缩` : `${label}上传中`) },
        onProcessing: progress => { setUploadProgress(progress); setUploading(`${label}压缩处理中`) },
      })
    } finally {
      if (uploadController.current === controller) { uploadController.current=null; setUploading(''); setUploadProgress(0) }
    }
  }
  const submit = async (event: FormEvent) => { event.preventDefault(); setError(''); if (uploading) return setError('请等待文件上传完成'); if (!form.wechat && !form.phone) return setError('微信号、手机号至少填写一个'); try { const base=type === 'work' ? '/works' : '/bounties'; await api(id?`${base}/${id}`:base, { method: id?'PATCH':'POST', body: JSON.stringify(form) }); nav('/account') } catch (e) { setError((e as Error).message) } }
  const uploadVideo = async (file?: File) => { if (!file) return; setError(''); if (file.type !== 'video/mp4') return setError('视频必须为 MP4 文件'); if (file.size > 500 * 1024 * 1024) return setError('视频最大上传 500MB'); try { const result=await uploadMedia(file, '视频', videoMode === 'smooth' || file.size > 200 * 1024 * 1024, videoMode); setForm((current:any)=>({...current,video:result.url})) } catch(reason){if((reason as Error).name!=='AbortError')setError((reason as Error).message)} }
  const uploadScreenshots = async (files: File[]) => { setError(''); try { const urls:string[]=[]; for(const file of files.slice(0,5)) urls.push((await uploadMedia(await prepareImageFile(file), '截图')).url); setForm((current:any)=>({...current,screenshots:urls})) } catch(reason){if((reason as Error).name!=='AbortError')setError((reason as Error).message)} }
  return <SiteLayout><AuthGate><section className="form-page"><PageTitle eyebrow={type === 'work' ? 'PUBLISH WORK' : 'PUBLISH BOUNTY'} title={`${id?'编辑':'发布'}${type === 'work' ? '作品' : '悬赏'}`} /><form onSubmit={submit}>
    <label>标题<input required value={form.title || ''} onChange={e => setForm({...form,title:e.target.value})}/></label>
    <label>分类<select value={form.category} onChange={e => setForm({...form,category:e.target.value})}>{categoryOptions.slice(1).map(v => <option key={v}>{v}</option>)}</select></label>
    {type === 'work' ? <><label>作品简介（100 字以内）<textarea required maxLength={100} value={form.summary || ''} onChange={e => setForm({...form,summary:e.target.value})}/></label>
      <label>作品封面（选择后裁剪为 1:1，超过 10MB 自动压缩）<input type="file" accept="image/*" required={!id && !form.cover} onChange={async e => { const file=e.target.files?.[0]; e.target.value=''; if (!file) return; try { setUploading('图片处理中...'); setCoverFile(await prepareImageFile(file)) } catch(reason){setError((reason as Error).message)} finally{setUploading('')} }}/>{form.cover&&<img className="form-media-preview" src={form.cover} alt="作品封面"/>}</label>
      <label>视频画质<div className="video-mode"><button type="button" className={videoMode==='original'?'active':''} onClick={()=>setVideoMode('original')}><b>原画</b><span>保留原始清晰度</span></button><button type="button" className={videoMode==='smooth'?'active':''} onClick={()=>setVideoMode('smooth')}><b>流畅压缩</b><span>体积约缩小 94%，播放更流畅</span></button></div></label>
      <label>演示视频（MP4，原画超过 200MB 自动压缩，最大 500MB，时长不限）<input type="file" accept="video/mp4" required={!id && !form.video} onChange={e => {void uploadVideo(e.target.files?.[0]);e.target.value=''}}/>{form.video&&<video className="form-video-preview" src={form.video} controls preload="metadata"/>}</label>
      <label>作品截图（可选，最多 5 张，超过 10MB 自动压缩）<input type="file" accept="image/*" multiple onChange={e => {void uploadScreenshots(Array.from(e.target.files||[]));e.target.value=''}}/></label></> : <label>预算<input type="number" min="0" required value={form.budget || ''} onChange={e => setForm({...form,budget:Number(e.target.value)})}/></label>}
    <label>详细介绍<RichTextEditor value={form.content || ''} onChange={content=>setForm({...form,content})}/></label>
    <div className="two-cols"><label>微信号<input value={form.wechat || ''} onChange={e => setForm({...form,wechat:e.target.value})}/></label><label>手机号<input value={form.phone || ''} onChange={e => setForm({...form,phone:e.target.value})}/></label></div>
    {uploading&&<div className="upload-progress"><div><span>{uploading}</span><b>{uploadProgress}%</b></div><button type="button" onClick={cancelUpload}>取消上传</button></div>}<ErrorText error={error}/><button className="solid-action" disabled={Boolean(uploading)}>{id ? '保存修改' : '提交审核'}</button>
  </form>{coverFile&&<CropDialog file={coverFile} onCancel={()=>{cancelUpload();setCoverFile(null)}} onConfirm={async file=>{try{const result=await uploadMedia(file,'封面');setForm((current:any)=>({...current,cover:result.url}));setCoverFile(null)}catch(reason){if((reason as Error).name!=='AbortError')throw reason}}}/>}</section></AuthGate></SiteLayout>
}

export function PrivacyPage(){const [content,setContent]=useState('');useEffect(()=>{api<any>('/home').then(data=>setContent(data.settings?.privacy||'源创坞仅收集完成账号、内容发布与联系功能所必需的信息。联系方式仅在用户主动发布的内容中展示。'))},[]);return <SiteLayout><article className="detail-page narrow"><PageTitle eyebrow="PRIVACY" title="隐私政策"/><div className="detail-body" dangerouslySetInnerHTML={{__html:content}}/></article></SiteLayout>}
