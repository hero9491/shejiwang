import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDownRight,
  ArrowRight,
  ChevronRight,
  CircleUserRound,
  Copy,
  Menu,
  Search,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react'
import { motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './AuthContext'
import { api, type Bounty, type Work } from './api'
import { AccountPage, ArticleDetailPage, ArticlesPage, BountiesPage, BountyDetailPage, LoginPage, PrivacyPage, PublishPage, WorkDetailPage, WorksPage } from './Pages'

const portrait =
  'https://shrug-person-78902957.figma.site/_components/v2/d24c01ad3a56fc65e942a1f501eb73db42d7cf9a/Rectangle_40443.81459862.png'

const galleryImages = [
  'https://motionsites.ai/assets/hero-space-voyage-preview-eECLH3Yc.gif',
  'https://motionsites.ai/assets/hero-codenest-preview-Cgppc2qV.gif',
  'https://motionsites.ai/assets/hero-vex-ventures-preview-BczMFIiw.gif',
  'https://motionsites.ai/assets/hero-stellar-ai-v2-preview-DjvxjG3C.gif',
  'https://motionsites.ai/assets/hero-asme-preview-B_nGDnTP.gif',
  'https://motionsites.ai/assets/hero-transform-data-preview-Cx5OU29N.gif',
  'https://motionsites.ai/assets/hero-vitara-preview-Cjz2QYyU.gif',
  'https://motionsites.ai/assets/hero-terra-preview-BFjrCr7T.gif',
  'https://motionsites.ai/assets/hero-skyelite-preview-DHaZIgUv.gif',
  'https://motionsites.ai/assets/hero-aethera-preview-DknSlcTa.gif',
  'https://motionsites.ai/assets/hero-designpro-preview-D8c5_een.gif',
  'https://motionsites.ai/assets/hero-stellar-ai-preview-D3HL6bw1.gif',
  'https://motionsites.ai/assets/hero-xportfolio-preview-D4A8maiC.gif',
  'https://motionsites.ai/assets/hero-orbit-web3-preview-BXt4OttD.gif',
  'https://motionsites.ai/assets/hero-nexora-preview-cx5HmUgo.gif',
  'https://motionsites.ai/assets/hero-evr-ventures-preview-DZxeVFEX.gif',
  'https://motionsites.ai/assets/hero-planet-orbit-preview-DWAP8Z1P.gif',
  'https://motionsites.ai/assets/hero-new-era-preview-CocuDUm9.gif',
  'https://motionsites.ai/assets/hero-wealth-preview-B70idl_u.gif',
  'https://motionsites.ai/assets/hero-luminex-preview-CxOP7ce6.gif',
]
type GalleryItem = { id: number; image: string; workId: number | null; title: string }
type FeaturedProject = { number: string; category: string; title: string; summary: string; image: string; likes: number; href: string }

const ease = [0.25, 0.1, 0.25, 1] as const

function FadeIn({ children, delay = 0, y = 28, className = '' }: { children: ReactNode; delay?: number; y?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.75, delay, ease }}
    >
      {children}
    </motion.div>
  )
}

function PrimaryButton({ children, href = '#works' }: { children: ReactNode; href?: string }) {
  return (
    <Link className="primary-button group" to={href}>
      <span>{children}</span>
      <ArrowDownRight className="h-5 w-5 transition-transform duration-300 group-hover:rotate-[-45deg]" />
    </Link>
  )
}

function Header() {
  const [open, setOpen] = useState(false)
  const { user } = useAuth()
  const links = [
    ['作品市集', '/works'],
    ['悬赏大厅', '/bounties'],
    ['政策干货', '/articles'],
    ['个人中心', '/account'],
  ]

  return (
    <header className="absolute inset-x-0 top-0 z-50 px-5 pt-5 sm:px-8 md:px-10 md:pt-7">
      <nav className="mx-auto flex max-w-[1600px] items-center justify-between border-b border-white/15 pb-4 text-[#d7e2ea]">
        <Link to="/" className="flex items-center gap-2 text-lg font-bold tracking-[0.08em]" aria-label="源创坞首页">
          <span className="grid h-8 w-8 place-items-center rounded-full border border-white/30"><Sparkles className="h-4 w-4" /></span>
          源创坞
        </Link>
        <div className="hidden items-center gap-8 text-sm font-medium md:flex lg:gap-12 lg:text-base">
          {links.map(([label, href]) => <Link key={label} className="nav-link" to={href}>{label}</Link>)}
        </div>
        <div className="hidden items-center gap-3 md:flex">
          <Link className="icon-button" to="/works" aria-label="搜索作品"><Search className="h-5 w-5" /></Link>
          {user
            ? <Link className="login-button" to="/account"><CircleUserRound className="h-5 w-5" />{user.nickname}</Link>
            : <Link className="login-button" to="/login"><CircleUserRound className="h-5 w-5" />登录 / 注册</Link>}
        </div>
        <button className="icon-button md:hidden" onClick={() => setOpen(!open)} aria-label={open ? '关闭菜单' : '打开菜单'}>
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </nav>
      {open && (
        <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="mt-3 bg-[#151515] p-5 shadow-2xl md:hidden">
          {links.map(([label, href]) => <Link key={label} onClick={() => setOpen(false)} className="flex items-center justify-between border-b border-white/10 py-4 text-lg" to={href}>{label}<ChevronRight /></Link>)}
          <Link onClick={() => setOpen(false)} className="mt-5 flex items-center gap-2 text-sm text-white/70" to={user ? '/account' : '/login'}><CircleUserRound className="h-5 w-5" />{user ? user.nickname : '登录 / 注册'}</Link>
        </motion.div>
      )}
    </header>
  )
}

function Hero() {
  const portraitRef = useRef<HTMLDivElement>(null)
  const prefersReducedMotion = useReducedMotion()
  const portraitX = useMotionValue(0)
  const portraitY = useMotionValue(0)
  const smoothX = useSpring(portraitX, { stiffness: 130, damping: 20, mass: 0.7 })
  const smoothY = useSpring(portraitY, { stiffness: 130, damping: 20, mass: 0.7 })

  const followPointer = (event: React.PointerEvent<HTMLElement>) => {
    if (prefersReducedMotion || event.pointerType === 'touch') return
    const bounds = event.currentTarget.getBoundingClientRect()
    const horizontal = (event.clientX - bounds.left) / bounds.width - 0.5
    const vertical = (event.clientY - bounds.top) / bounds.height - 0.5
    portraitX.set(horizontal * (portraitRef.current?.offsetWidth ?? 0))
    portraitY.set(vertical * 14)
  }

  const resetPortrait = () => {
    portraitX.set(0)
    portraitY.set(0)
  }

  return (
    <section id="top" className="hero-section" onPointerMove={followPointer} onPointerLeave={resetPortrait}>
      <Header />
      <div className="hero-word-wrap">
        <motion.div className="hero-word" initial={{ opacity: 0, y: 60 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.15, ease }}>
          源创坞
        </motion.div>
      </div>
      <motion.div ref={portraitRef} className="hero-portrait-wrap" style={{ x: smoothX, y: smoothY }}>
        <motion.img
          className="hero-portrait"
          src={portrait}
          alt="创作者 3D 人物形象"
          initial={{ opacity: 0, y: 50, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 1, delay: 0.45, ease }}
        />
      </motion.div>
      <motion.div className="hero-bottom" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.65, ease }}>
        <div>
          <p className="hero-kicker">个人开发者优质作品平台</p>
          <p className="hero-copy">让好作品被看见，让真实需求找到合适的人。</p>
        </div>
        <div className="flex flex-wrap gap-3"><PrimaryButton href="/works/new">发布作品</PrimaryButton><PrimaryButton href="/bounties/new">发布悬赏</PrimaryButton></div>
      </motion.div>
      <div className="hero-index">YCW / 01</div>
    </section>
  )
}

function Marquee() {
  const ref = useRef<HTMLElement>(null)
  const [offset, setOffset] = useState(0)
  const [items, setItems] = useState<GalleryItem[]>(galleryImages.map((image, index) => ({ id: index + 1, image, workId: null, title: '源创坞作品预览' })))

  useEffect(() => {
    const onScroll = () => {
      if (!ref.current) return
      setOffset((window.scrollY - ref.current.offsetTop + window.innerHeight) * 0.16)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    api<{ gallery: GalleryItem[] }>('/home').then(data => setItems(data.gallery || [])).catch(() => {})
  }, [])

  const midpoint = Math.ceil(items.length / 2)
  const firstHalf = items.slice(0, midpoint)
  const secondHalf = items.slice(midpoint)
  const rowA = [...firstHalf, ...firstHalf]
  const rowB = [...secondHalf, ...secondHalf]
  const renderItem = (item: GalleryItem, index: number) => {
    const image = <img src={item.image} alt={item.title} loading="lazy" />
    return item.workId
      ? <Link className="marquee-item" to={`/works/${item.workId}`} key={`${item.id}-${index}`}>{image}</Link>
      : <div className="marquee-item" key={`${item.id}-${index}`}>{image}</div>
  }
  return (
    <section ref={ref} className="marquee-section" aria-label="精选作品预览">
      <div className="marquee-row" style={{ transform: `translate3d(${offset - 500}px,0,0)` }}>
        {rowA.map(renderItem)}
      </div>
      <div className="marquee-row" style={{ transform: `translate3d(${-offset - 300}px,0,0)` }}>
        {rowB.map(renderItem)}
      </div>
    </section>
  )
}

function EntrySection() {
  const entries = [
    { no: '01', title: '作品市集', copy: '发现独立开发者的真实作品，从 AI 工具到小程序，每个想法都值得被看见。', href: '/works' },
    { no: '02', title: '悬赏大厅', copy: '把明确需求交给合适的人。直接联系、快速沟通，不让好机会困在流程里。', href: '/bounties' },
    { no: '03', title: '政策干货', copy: '软著、备案与补贴政策，整理创作者真正需要的实用信息。', href: '/articles' },
  ]
  return (
    <section className="entry-section">
      <FadeIn><p className="section-eyebrow">从这里开始</p></FadeIn>
      <FadeIn delay={0.05}><h2 className="light-heading">创作与需求<br />在这里相遇</h2></FadeIn>
      <div className="entry-list">
        {entries.map((entry, i) => (
          <FadeIn key={entry.title} delay={i * 0.08}>
            <a href={entry.href} className="entry-item group">
              <span className="entry-number">{entry.no}</span>
              <div><h3>{entry.title}</h3><p>{entry.copy}</p></div>
              <ArrowRight className="entry-arrow" />
            </a>
          </FadeIn>
        ))}
      </div>
    </section>
  )
}

function ProjectCard({ project, index }: { project: FeaturedProject; index: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const scale = useTransform(scrollYProgress, [0.25, 0.8], [1, 0.96 - index * 0.01])
  return (
    <div ref={ref} className="project-shell">
      <motion.article className="project-card" style={{ scale, top: `${84 + index * 24}px` }}>
        <div className="project-meta">
          <span className="project-number">{project.number}</span>
          <div className="project-name"><span>{project.category}</span><h3>{project.title}</h3></div>
          <a href={project.href} className="ghost-button">查看作品 <ArrowRight className="h-4 w-4" /></a>
        </div>
        <div className="project-media">
          <img src={project.image} alt={`${project.title} 项目预览`} loading="lazy" />
          <div className="project-caption"><p>{project.summary}</p><span><Trophy className="h-4 w-4" /> {project.likes} 人喜欢</span></div>
        </div>
      </motion.article>
    </div>
  )
}

function ProjectsSection() {
  const [liveProjects, setLiveProjects] = useState<FeaturedProject[]>([])
  useEffect(() => { api<{recommended: Work[]}>('/home').then(data => {
    setLiveProjects(data.recommended.slice(0, 8).map((item, index) => ({ number: String(index + 1).padStart(2, '0'), category: item.category, title: item.title, summary: item.summary, image: item.cover, likes: item.likes, href: `/works/${item.id}` })))
  }).catch(() => setLiveProjects([])) }, [])
  return (
    <section id="works" className="projects-section">
      <div className="section-heading-row">
        <div><p className="section-eyebrow text-white/50">精选作品</p><h2 className="dark-heading">本周值得<br />被看见</h2></div>
        <a href="/works" className="text-link">进入作品市集 <ArrowRight className="h-5 w-5" /></a>
      </div>
      {liveProjects.map((project, index) => <ProjectCard key={project.title} project={project} index={index} />)}
    </section>
  )
}

function BountiesSection() {
  const [liveBounties, setLiveBounties] = useState<Array<{ id: number; title: string; category: string; budget: string; time: string }>>([])
  useEffect(() => {
    api<{bounties: Bounty[]}>('/home')
      .then(data => setLiveBounties(data.bounties.map(item => ({ id: item.id, title: item.title, category: item.category, budget: `¥ ${Number(item.budget).toLocaleString()}`, time: new Date(item.createdAt).toLocaleDateString() }))))
      .catch(() => setLiveBounties([]))
  }, [])
  return (
    <section id="bounties" className="bounties-section">
      <div className="bounty-intro">
        <FadeIn><p className="section-eyebrow">最新悬赏</p></FadeIn>
        <FadeIn delay={0.08}><h2>找到下一个<br />值得投入的项目</h2></FadeIn>
        <FadeIn delay={0.16}><p>需求直接、预算透明、联系方式清晰。跳过冗长流程，从一次有效沟通开始。</p></FadeIn>
        <FadeIn delay={0.2}><PrimaryButton href="/bounties/new">发布悬赏</PrimaryButton></FadeIn>
      </div>
      <div className="bounty-list">
        {liveBounties.length ? liveBounties.map((item, i) => (
          <FadeIn key={item.id} delay={i * 0.08}>
            <a href={`/bounties/${item.id}`} className="bounty-item group">
              <span className="bounty-category">{item.category}</span>
              <div><h3>{item.title}</h3><p>{item.time}</p></div>
              <strong>{item.budget}</strong>
              <ArrowDownRight className="h-6 w-6 transition-transform group-hover:-rotate-45" />
            </a>
          </FadeIn>
        )) : <p className="bounty-empty">暂无已上线悬赏</p>}
      </div>
    </section>
  )
}

function RankingsSection() {
  const [data, setData] = useState<{ranking: Work[]; hot: Work[]; recommended: Work[]}>({ ranking: [], hot: [], recommended: [] })
  useEffect(() => { api<any>('/home').then(setData).catch(() => {}) }, [])
  const columns = [{ title: '累计浏览排行', items: data.ranking }, { title: '近 7 日热榜', items: data.hot }, { title: '官方推荐', items: data.recommended }]
  return <section className="ranking-section"><div><p className="section-eyebrow">DISCOVER</p><h2>发现正在发生的创造</h2></div><div className="ranking-columns">{columns.map(column => <div key={column.title}><h3>{column.title}</h3>{column.items.length ? column.items.slice(0, 5).map((item, index) => <a href={`/works/${item.id}`} key={item.id}><b>{String(index + 1).padStart(2, '0')}</b><span>{item.title}</span><small>{item.views} 浏览</small></a>) : <p>暂无数据</p>}</div>)}</div></section>
}

function Footer() {
  const [settings, setSettings] = useState<Record<string,string>>({})
  const [copied, setCopied] = useState(false)
  useEffect(() => { api<any>('/home').then(data => setSettings(data.settings || {})).catch(() => {}) }, [])
  const copyWechat = async () => { await navigator.clipboard.writeText(settings.contactWechat); setCopied(true); setTimeout(() => setCopied(false), 2000) }
  return (
    <footer id="insights" className="site-footer">
      <div className="footer-top"><p>下一件好作品，<br />从现在开始。</p><PrimaryButton href="/login">加入源创坞</PrimaryButton></div>
      <div className="footer-bottom">
        <span>© 2026 源创坞 {settings.icp || ''}</span>
        <p>{settings.disclaimer || '本平台仅提供信息展示服务，用户间合作与交易为自主行为，平台不承担任何责任'}</p>
        <div><Link to="/privacy">隐私政策</Link>{settings.contactWechat ? <button type="button" onClick={copyWechat}>{copied ? '微信号已复制' : `联系我们：微信 ${settings.contactWechat}`}</button> : <span>联系我们：暂未配置</span>}<button aria-label="复制网站链接" onClick={()=>navigator.clipboard.writeText(location.href)}><Copy className="h-4 w-4" /></button></div>
      </div>
      <div id="account" className="sr-only">登录注册入口</div>
    </footer>
  )
}

function HomePage() {
  return (
    <main className="app-shell">
      <Hero />
      <Marquee />
      <EntrySection />
      <ProjectsSection />
      <BountiesSection />
      <RankingsSection />
      <Footer />
    </main>
  )
}

export default function App() {
  return <BrowserRouter><AuthProvider><Routes>
    <Route path="/" element={<HomePage />} />
    <Route path="/works" element={<WorksPage />} /><Route path="/works/new" element={<PublishPage type="work" />} /><Route path="/works/:id/edit" element={<PublishPage type="work" />} /><Route path="/works/:id" element={<WorkDetailPage />} />
    <Route path="/bounties" element={<BountiesPage />} /><Route path="/bounties/new" element={<PublishPage type="bounty" />} /><Route path="/bounties/:id/edit" element={<PublishPage type="bounty" />} /><Route path="/bounties/:id" element={<BountyDetailPage />} />
    <Route path="/articles" element={<ArticlesPage />} /><Route path="/articles/:id" element={<ArticleDetailPage />} />
    <Route path="/login" element={<LoginPage />} /><Route path="/account" element={<AccountPage />} /><Route path="/privacy" element={<PrivacyPage />} />
    <Route path="*" element={<main className="site-page"><section className="content-page"><p>NOT FOUND</p><h1>页面不存在</h1><Link className="solid-action" to="/">返回首页</Link></section></main>} />
  </Routes></AuthProvider></BrowserRouter>
}
