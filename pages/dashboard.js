import { useState, useEffect, useMemo, useRef, createContext, useContext } from 'react'
import { useRouter } from 'next/router'
import Head from 'next/head'
import { useLang, useTheme } from './_app'
import { t } from '../lib/i18n'
import { playSendSound } from '../lib/sound'

// ─── Brand Color Palettes — Forest Green ──────────────────────────────────
const C_DARK = {
  navy:    '#0A0F0A',
  gold:    '#4ADE80',
  goldL:   '#7AE89F',
  goldD:   '#22A35A',
  blue:    '#0F2F0F',
  surface: '#0D1A0D',
  emerald: '#34D399',
  silver:  '#8AAB8A',
  locked:  '#2A3A2A',
  white:   '#E8F0E8',
  red:     '#F0807A',
  purple:  '#A78BFA',
  g10: 'rgba(74,222,128,0.08)', g15: 'rgba(74,222,128,0.12)',
  g20: 'rgba(74,222,128,0.16)', g30: 'rgba(74,222,128,0.26)',
  w10: 'rgba(232,240,232,0.10)', w20: 'rgba(232,240,232,0.20)',
  w40: 'rgba(232,240,232,0.40)', w50: 'rgba(232,240,232,0.50)',
  lk30: 'rgba(42,58,42,0.45)',
}
const C_LIGHT = {
  navy:    '#F2F7F0',
  gold:    '#1C8A4D',
  goldL:   '#239B5A',
  goldD:   '#146238',
  blue:    '#E8F2E6',
  surface: '#FFFFFF',
  emerald: '#0F9D6E',
  silver:  '#5B6B5B',
  locked:  '#D7DED5',
  white:   '#142016',
  red:     '#C0463F',
  purple:  '#7C5FD1',
  g10: 'rgba(28,138,77,0.06)', g15: 'rgba(28,138,77,0.10)',
  g20: 'rgba(28,138,77,0.12)', g30: 'rgba(28,138,77,0.22)',
  w10: 'rgba(20,32,22,0.06)',  w20: 'rgba(20,32,22,0.12)',
  w40: 'rgba(20,32,22,0.25)',  w50: 'rgba(20,32,22,0.35)',
  lk30: 'rgba(190,200,188,0.5)',
}
const PaletteCtx = createContext(C_DARK)
const usePalette = () => useContext(PaletteCtx)

// ─── Sidebar ───────────────────────────────────────────────────────────────
function Sidebar({ user, view, setView, onLogout, lang, collapsed, onToggleCollapse }) {
  const C = usePalette()
  const isCoursesView = ['courses','lessons','lesson','quiz','quizResult'].includes(view)
  const navItems = [
    { icon: '🏠', label: lang === 'ar' ? 'لوحة التحكم'    : 'Dashboard',  id: 'courses'  },
    { icon: '🌐', label: lang === 'ar' ? 'مجتمع الطلاب'    : 'Community',  id: 'community' },
    { icon: '👤', label: lang === 'ar' ? 'ملفي الشخصي'    : 'Profile',    id: 'profile'  },
    { icon: '💬', label: lang === 'ar' ? 'التواصل المباشر' : 'Support',    href: 'https://wa.me/00962790360675' },
  ]
  return (
    <aside style={{
      position: 'fixed', right: 0, top: 0, height: '100%', width: collapsed ? '72px' : '240px',
      background: C.surface, borderLeft: `1px solid ${C.g20}`,
      display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
      zIndex: 40, boxShadow: '-4px 0 30px rgba(0,0,0,0.5)',
      transition: 'width 0.2s', overflow: 'hidden',
    }}>
      {/* Logo */}
      <div>
        <div style={{ padding: collapsed ? '20px 0 16px' : '20px 20px 16px', borderBottom: `1px solid ${C.g20}`, display: 'flex', alignItems: 'center', justifyContent: collapsed ? 'center' : 'space-between', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '50%', border: `1px solid ${C.gold}`, background: `radial-gradient(circle at 30% 30%, ${C.g20}, transparent)`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <span style={{ color: C.gold, fontWeight: '700', fontSize: '18px', fontFamily: "'El Messiri',serif" }}>ب</span>
            </div>
            {!collapsed && (
              <div style={{ minWidth: 0, overflow: 'hidden' }}>
                <p style={{ color: C.gold, fontWeight: '900', fontSize: '12px', letterSpacing: '0.5px', marginBottom: '2px', whiteSpace: 'nowrap' }}>{lang === 'ar' ? 'بشار العسلي' : 'Bashar Al-Asali'}</p>
                <p style={{ color: C.silver, fontSize: '11px', whiteSpace: 'nowrap' }}>EBAY ACADEMY</p>
              </div>
            )}
          </div>
          {!collapsed && (
            <button onClick={onToggleCollapse} title={lang === 'ar' ? 'تصغير القائمة' : 'Collapse menu'} style={{
              flexShrink: 0, width: '26px', height: '26px', display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'none', border: `1px solid ${C.g20}`, borderRadius: '7px', color: C.silver, cursor: 'pointer', fontSize: '13px',
            }}>☰</button>
          )}
        </div>

        {collapsed && (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0' }}>
            <button onClick={onToggleCollapse} title={lang === 'ar' ? 'توسيع القائمة' : 'Expand menu'} style={{
              width: '26px', height: '26px', display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'none', border: `1px solid ${C.g20}`, borderRadius: '7px', color: C.silver, cursor: 'pointer', fontSize: '13px',
            }}>☰</button>
          </div>
        )}

        {/* Navigation */}
        <nav style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {navItems.map((item, i) => {
            const isActive = item.id === 'courses' ? isCoursesView : view === item.id
            if (item.href) return (
              <a key={i} href={item.href} target="_blank" rel="noreferrer" title={collapsed ? item.label : undefined} style={{
                display: 'flex', alignItems: 'center', justifyContent: collapsed ? 'center' : 'flex-start', gap: '12px', padding: collapsed ? '10px' : '10px 14px', borderRadius: '12px',
                textDecoration: 'none', color: C.silver, fontSize: '13px', fontWeight: '600',
                transition: 'all 0.2s', border: '1px solid transparent',
              }}>
                <span style={{ fontSize: '18px' }}>{item.icon}</span>
                {!collapsed && <span>{item.label}</span>}
              </a>
            )
            return (
              <button key={i} onClick={() => setView(item.id)} title={collapsed ? item.label : undefined} style={{
                display: 'flex', alignItems: 'center', justifyContent: collapsed ? 'center' : 'flex-start', gap: '12px', padding: collapsed ? '10px' : '10px 14px', borderRadius: '12px',
                cursor: 'pointer', width: '100%', textAlign: 'right',
                background: isActive ? C.g20 : 'transparent',
                border: `1px solid ${isActive ? C.g30 : 'transparent'}`,
                color: isActive ? C.gold : C.silver,
                fontSize: '13px', fontWeight: '600', transition: 'all 0.2s',
              }}>
                <span style={{ fontSize: '18px' }}>{item.icon}</span>
                {!collapsed && <span style={{ flex: 1 }}>{item.label}</span>}
                {!collapsed && isActive && <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: C.gold, flexShrink: 0 }} />}
              </button>
            )
          })}
        </nav>
      </div>

      {/* User + Logout */}
      <div style={{ padding: collapsed ? '12px 8px 16px' : '12px 12px 16px', borderTop: `1px solid ${C.g20}` }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: collapsed ? 'center' : 'flex-start', gap: '10px', padding: collapsed ? '8px 0' : '8px 10px', marginBottom: '6px' }}>
          <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: C.g20, border: `1px solid ${C.g30}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, overflow: 'hidden' }}>
            {user.photo
              ? <img src={user.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              : <span style={{ color: C.gold, fontSize: '12px', fontWeight: '700' }}>{user.avatar}</span>
            }
          </div>
          {!collapsed && (
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ color: C.white, fontSize: '13px', fontWeight: '600', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.name.split(' ')[0]}</p>
              <p style={{ color: C.silver, fontSize: '11px' }}>{lang === 'ar' ? 'طالب نشط' : 'Active Student'}</p>
            </div>
          )}
        </div>
        <button onClick={onLogout} title={collapsed ? (lang === 'ar' ? 'تسجيل الخروج' : 'Logout') : undefined} style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: collapsed ? 'center' : 'flex-start', gap: '10px', padding: collapsed ? '9px' : '9px 14px',
          borderRadius: '12px', background: 'transparent', border: 'none', cursor: 'pointer',
          color: C.red, fontSize: '13px', fontWeight: '600',
        }}>
          <span>🚪</span>
          {!collapsed && <span>{lang === 'ar' ? 'تسجيل الخروج' : 'Logout'}</span>}
        </button>
      </div>
    </aside>
  )
}

// ─── Welcome Banner ────────────────────────────────────────────────────────
function WelcomeBanner({ user, lang, lastLesson, onContinue }) {
  const C = usePalette()
  const hour = new Date().getHours()
  const greeting = lang === 'ar'
    ? (hour < 12 ? 'صباح الخير' : hour < 17 ? 'مساء الخير' : 'مساء النور')
    : (hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening')
  return (
    <div style={{
      position: 'relative', overflow: 'hidden', borderRadius: '20px',
      background: `linear-gradient(135deg, ${C.blue} 0%, ${C.surface} 50%, ${C.navy} 100%)`,
      border: `1px solid ${C.g20}`, padding: '28px 32px', marginBottom: '28px'
    }}>
      <div style={{ position: 'absolute', top: '-60px', left: '-60px', width: '200px', height: '200px', borderRadius: '50%', background: 'rgba(74,222,128,0.05)', pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', bottom: '-40px', right: '20%', width: '160px', height: '160px', borderRadius: '50%', background: 'rgba(74,222,128,0.04)', pointerEvents: 'none' }} />
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '24px', flexWrap: 'wrap' }}>
        <div>
          <p style={{ color: C.silver, fontSize: '13px', marginBottom: '6px' }}>{greeting} 👋</p>
          <h1 style={{ fontSize: '24px', fontWeight: '900', color: C.white, marginBottom: '8px', lineHeight: 1.3 }}>
            {lang === 'ar' ? 'مرحباً، ' : 'Welcome, '}
            <span style={{ color: C.gold }}>{user.name.split(' ')[0]}</span>
          </h1>
          <p style={{ color: C.silver, fontSize: '13px' }}>
            {user.allowedCourse === 'aifilm'
              ? (lang === 'ar' ? 'أنت في المسار الصحيح نحو احتراف صناعة الأفلام بالذكاء الاصطناعي' : "You're on the right track to mastering AI filmmaking")
              : (lang === 'ar' ? 'أنت في المسار الصحيح نحو احتراف البيع على eBay' : "You're on the right track to mastering eBay")}
          </p>
        </div>
        {lastLesson && (
          <div style={{ background: C.g10, borderRadius: '16px', padding: '16px 20px', border: `1px solid ${C.g30}`, textAlign: 'center', minWidth: '190px' }}>
            <p style={{ color: C.silver, fontSize: '11px', marginBottom: '6px' }}>{lang === 'ar' ? 'آخر درس' : 'Last Lesson'}</p>
            <p style={{ color: C.white, fontSize: '12px', fontWeight: '600', marginBottom: '12px', maxWidth: '160px' }}>
              {lang === 'ar' ? (lastLesson.title || lastLesson.titleEn) : (lastLesson.titleEn || lastLesson.title)}
            </p>
            <button onClick={onContinue} style={{
              background: C.gold, color: C.navy, padding: '7px 18px', borderRadius: '10px',
              border: 'none', fontSize: '13px', fontWeight: '900', cursor: 'pointer', transition: 'background 0.2s',
            }}>▶ {lang === 'ar' ? 'استمر' : 'Continue'}</button>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Learner Stats ─────────────────────────────────────────────────────────
function LearnerStats({ user, lang, COURSES_DATA }) {
  const C = usePalette()
  const courseIds = COURSES_DATA?.[user.allowedCourse]?.lessons || []
  const completed  = courseIds.filter(id => user.progress[id]).length
  const total      = courseIds.length
  const pct        = total ? Math.round((completed / total) * 100) : 0
  const certs      = total > 0 && courseIds.every(id => user.progress[id]) ? 1 : 0
  const today = new Date().toISOString().split('T')[0]
  const streakDays = user.lastActiveAt
    ? (today === user.lastActiveAt ? completed || 1 : 0)
    : 0
  const stats = [
    { icon: '📊', label: lang==='ar'?'الإنجاز الكلي':'Overall Progress',   value: `${pct}%`,         sub: lang==='ar'?'من الدورة':'of course',            color: C.gold,    bg: C.g10,                     border: C.g20 },
    { icon: '✅', label: lang==='ar'?'دروس مكتملة':'Completed',            value: String(completed), sub: `${lang==='ar'?'من':''} ${total} ${lang==='ar'?'درس':'lessons'}`, color: C.emerald, bg: 'rgba(46,204,113,0.10)',  border: 'rgba(46,204,113,0.20)' },
    { icon: '🔥', label: lang==='ar'?'سلسلة التعلم':'Streak',              value: streakDays > 0 ? String(streakDays) : '—', sub: lang==='ar'?'يوم نشاط':'active days', color: C.red, bg: 'rgba(252,129,129,0.10)', border: 'rgba(252,129,129,0.20)' },
    { icon: '🏆', label: lang==='ar'?'الشهادات':'Certificates',            value: String(certs),     sub: certs===0?(lang==='ar'?'أكمل دورة للحصول على شهادة':'Complete a course'):(lang==='ar'?'مكتسبة':'Earned'), color: C.purple, bg: 'rgba(183,148,244,0.10)', border: 'rgba(183,148,244,0.20)' },
  ]
  return (
    <div className="dash-stats-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: '16px', marginBottom: '28px' }}>
      {stats.map((s, i) => (
        <div key={i} style={{ background: C.surface, borderRadius: '18px', padding: '18px', border: `1px solid ${s.border}` }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '14px', background: s.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px', marginBottom: '14px' }}>{s.icon}</div>
          <p style={{ color: C.silver, fontSize: '11px', marginBottom: '4px' }}>{s.label}</p>
          <p style={{ fontSize: '28px', fontWeight: '900', color: s.color, marginBottom: '4px', lineHeight: 1 }}>{s.value}</p>
          <p style={{ color: C.silver, fontSize: '11px', lineHeight: 1.4 }}>{s.sub}</p>
        </div>
      ))}
    </div>
  )
}

// ─── Progress Milestones ───────────────────────────────────────────────────
function ProgressMilestones({ progress, lang }) {
  const C = usePalette()
  const milestones = [
    { percent: 10,  icon: '🌱', label: lang==='ar'?'بداية الرحلة':'Start'    },
    { percent: 25,  icon: '⚡', label: lang==='ar'?'مبتدئ نشط':'Beginner'    },
    { percent: 50,  icon: '🔥', label: lang==='ar'?'منتصف الطريق':'Halfway'   },
    { percent: 75,  icon: '💎', label: lang==='ar'?'متقدم':'Advanced'         },
    { percent: 100, icon: '🏆', label: lang==='ar'?'خبير eBay':'eBay Expert'  },
  ]
  return (
    <div style={{ background: C.surface, borderRadius: '20px', padding: '22px 24px', border: `1px solid ${C.g20}`, marginBottom: '28px' }}>
      <h3 style={{ color: C.white, fontWeight: '800', fontSize: '15px', marginBottom: '20px' }}>
        {lang === 'ar' ? 'مسار الإنجاز' : 'Achievement Path'}
      </h3>
      <div style={{ height: '8px', background: C.lk30, borderRadius: '999px', marginBottom: '20px', overflow: 'hidden' }}>
        <div style={{ height: '100%', borderRadius: '999px', width: `${progress}%`, transition: 'width 0.7s ease', background: `linear-gradient(90deg, rgba(74,222,128,0.5), ${C.gold})` }} />
      </div>
      <div className="dash-milestones" style={{ display: 'flex', justifyContent: 'space-between' }}>
        {milestones.map((m, i) => {
          const done = progress >= m.percent
          return (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
              <div style={{
                width: '46px', height: '46px', borderRadius: '50%', fontSize: '20px',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: `2px solid ${done ? C.gold : C.locked}`,
                background: done ? C.g20 : 'rgba(74,85,104,0.2)',
                boxShadow: done ? '0 0 14px rgba(74,222,128,0.3)' : 'none',
                transition: 'all 0.3s',
              }}>{m.icon}</div>
              <span style={{ fontSize: '10px', color: done ? C.gold : C.silver, textAlign: 'center', maxWidth: '60px', lineHeight: 1.3 }}>{m.label}</span>
              <span style={{ fontSize: '10px', color: done ? C.emerald : C.silver }}>{m.percent}%</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ─── Lesson Notes ─────────────────────────────────────────────────────────
function LessonNotes({ lessonId, lang }) {
  const C = usePalette()
  const [note,    setNote]    = useState('')
  const [saved,   setSaved]   = useState('')   // '' | 'saving' | 'ok' | 'error'
  const [loading, setLoading] = useState(true)
  const [open,    setOpen]    = useState(false)
  const saveTimer = useRef(null)

  // جلب الملاحظة عند فتح القسم
  useEffect(() => {
    if (!open) return
    setLoading(true)
    fetch(`/api/lessons/${lessonId}/notes`)
      .then(r => r.json())
      .then(d => { setNote(d.note || ''); setLoading(false) })
      .catch(() => setLoading(false))
  }, [lessonId, open])

  // حفظ تلقائي بعد 1.5 ثانية من التوقف عن الكتابة
  function handleChange(val) {
    setNote(val)
    setSaved('')
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => saveNote(val), 1500)
  }

  async function saveNote(val) {
    setSaved('saving')
    try {
      const res = await fetch(`/api/lessons/${lessonId}/notes`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: val }),
      })
      setSaved(res.ok ? 'ok' : 'error')
      if (res.ok) setTimeout(() => setSaved(''), 2500)
    } catch {
      setSaved('error')
    }
  }

  const statusColor = saved === 'ok' ? C.emerald : saved === 'error' ? C.red : C.silver
  const statusText  = saved === 'saving'
    ? (lang === 'ar' ? '⏳ جاري الحفظ...' : '⏳ Saving...')
    : saved === 'ok'
    ? (lang === 'ar' ? '✅ تم الحفظ' : '✅ Saved')
    : saved === 'error'
    ? (lang === 'ar' ? '❌ فشل الحفظ' : '❌ Save failed')
    : (lang === 'ar' ? 'يُحفظ تلقائياً' : 'Auto-saved')

  return (
    <div style={{ marginTop: '24px', borderRadius: '16px', border: `1px solid ${C.g20}`, overflow: 'hidden', background: C.surface }}>
      {/* Header — toggle */}
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '14px 18px', background: 'transparent', border: 'none', cursor: 'pointer',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '18px' }}>📝</span>
          <span style={{ color: C.white, fontSize: '14px', fontWeight: '700' }}>
            {lang === 'ar' ? 'ملاحظاتي على هذا الدرس' : 'My Notes for This Lesson'}
          </span>
          <span style={{ fontSize: '11px', color: C.silver, background: C.g10, padding: '2px 8px', borderRadius: '20px', border: `1px solid ${C.g20}` }}>
            {lang === 'ar' ? 'خاصة بك فقط' : 'Private to you'}
          </span>
        </div>
        <span style={{ color: C.silver, fontSize: '18px', transition: 'transform 0.2s', transform: open ? 'rotate(180deg)' : 'none' }}>
          ▾
        </span>
      </button>

      {/* Body */}
      {open && (
        <div style={{ padding: '0 18px 18px', borderTop: `1px solid ${C.g15}` }}>
          {loading ? (
            <div style={{ padding: '20px', textAlign: 'center', color: C.silver, fontSize: '13px' }}>
              ⏳ {lang === 'ar' ? 'جاري التحميل...' : 'Loading...'}
            </div>
          ) : (
            <>
              <textarea
                value={note}
                onChange={e => handleChange(e.target.value)}
                placeholder={lang === 'ar'
                  ? 'اكتب ملاحظاتك هنا... (تُحفظ تلقائياً)'
                  : 'Write your notes here... (auto-saved)'}
                rows={6}
                style={{
                  width: '100%', marginTop: '14px',
                  background: C.navy, border: `1px solid ${C.g20}`,
                  borderRadius: '12px', padding: '14px 16px',
                  color: C.white, fontSize: '14px', lineHeight: '1.7',
                  resize: 'vertical', outline: 'none',
                  direction: 'rtl', fontFamily: 'inherit',
                  boxSizing: 'border-box', transition: 'border 0.2s',
                  minHeight: '120px',
                }}
                onFocus={e => e.target.style.borderColor = C.gold}
                onBlur={e  => e.target.style.borderColor = C.g20}
              />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '10px' }}>
                <span style={{ fontSize: '11px', color: statusColor, transition: 'color 0.3s' }}>
                  {statusText}
                </span>
                <span style={{ fontSize: '11px', color: C.silver }}>
                  {note.length} / 5000
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Community View (Lark-style messages) ─────────────────────────────────
const QUICK_REACTIONS = ['❤️', '🎉', '👍', '🔥']

function communityTimeAgo(iso, lang) {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime())
  const min = Math.floor(diff / 60000)
  if (min < 1) return lang === 'ar' ? 'الآن' : 'now'
  if (min < 60) return lang === 'ar' ? `منذ ${min} د` : `${min}m ago`
  const hr = Math.floor(min / 60)
  if (hr < 24) return lang === 'ar' ? `منذ ${hr} س` : `${hr}h ago`
  const d = Math.floor(hr / 24)
  return lang === 'ar' ? `منذ ${d} يوم` : `${d}d ago`
}

function ReactionPicker({ onPick }) {
  const C = usePalette()
  return (
    <div onClick={e => e.stopPropagation()} style={{
      display: 'flex', gap: '2px', background: C.surface, border: `1px solid ${C.g20}`,
      borderRadius: '10px', padding: '4px', margin: '6px 0', width: 'fit-content',
    }}>
      {QUICK_REACTIONS.map(e => (
        <button key={e} onClick={() => onPick(e)} style={{
          width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'none', border: 'none', cursor: 'pointer', fontSize: '16px', borderRadius: '6px',
        }}>{e}</button>
      ))}
    </div>
  )
}

function ReactionChips({ reactions, username, onToggle }) {
  const C = usePalette()
  const entries = Object.entries(reactions || {}).filter(([, users]) => users?.length > 0)
  if (!entries.length) return null
  return (
    <div style={{ display: 'flex', gap: '5px', marginTop: '6px', flexWrap: 'wrap' }}>
      {entries.map(([emoji, users]) => {
        const mine = users.includes(username)
        return (
          <button key={emoji} onClick={() => onToggle(emoji)} style={{
            display: 'flex', alignItems: 'center', gap: '4px',
            background: mine ? C.g15 : C.navy, border: `1px solid ${mine ? C.gold : C.g20}`,
            borderRadius: '7px', padding: '2px 8px', fontSize: '12px',
            color: mine ? C.gold : C.silver, cursor: 'pointer',
          }}>
            <span>{emoji}</span><span>{users.length}</span>
          </button>
        )
      })}
    </div>
  )
}

function MessageBubble({ children }) {
  const C = usePalette()
  return (
    <div style={{ background: C.navy, borderRadius: '10px', padding: '8px 13px', fontSize: '13.5px', lineHeight: '1.6', color: C.white, maxWidth: '380px', display: 'inline-block', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
      {children}
    </div>
  )
}

function CommunityView({ user, lang }) {
  const C = usePalette()
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [text, setText] = useState('')
  const [image, setImage] = useState(null)
  const [posting, setPosting] = useState(false)
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState(new Set())
  const [commentDrafts, setCommentDrafts] = useState({})
  const [commentBusy, setCommentBusy] = useState({})
  const [hoveredId, setHoveredId] = useState(null)
  const [pickerFor, setPickerFor] = useState(null)
  const [pickerForComment, setPickerForComment] = useState(null)
  const fileRef = useRef(null)

  useEffect(() => {
    fetch('/api/community/posts')
      .then(r => r.json())
      .then(d => { setPosts(d.posts || []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (!pickerFor) return
    const close = () => setPickerFor(null)
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [pickerFor])

  useEffect(() => {
    if (!pickerForComment) return
    const close = () => setPickerForComment(null)
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [pickerForComment])

  function handleImagePick(e) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) { setError(lang === 'ar' ? 'يرجى اختيار صورة' : 'Please select an image'); return }
    const reader = new FileReader()
    reader.onload = ev => {
      const img = new Image()
      img.onload = () => {
        const MAX_DIM = 1000
        let { width, height } = img
        if (width > MAX_DIM || height > MAX_DIM) {
          if (width > height) { height = Math.round(height * MAX_DIM / width); width = MAX_DIM }
          else { width = Math.round(width * MAX_DIM / height); height = MAX_DIM }
        }
        const canvas = document.createElement('canvas')
        canvas.width = width; canvas.height = height
        canvas.getContext('2d').drawImage(img, 0, 0, width, height)
        setImage(canvas.toDataURL('image/jpeg', 0.75))
        setError('')
      }
      img.src = ev.target.result
    }
    reader.readAsDataURL(file)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!text.trim() && !image) return
    playSendSound()
    setPosting(true); setError('')
    try {
      const res = await fetch('/api/community/posts', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.trim(), image }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || (lang === 'ar' ? 'حدث خطأ' : 'Something went wrong')); setPosting(false); return }
      setPosts(p => [data.post, ...p])
      setText(''); setImage(null); setPosting(false)
      if (fileRef.current) fileRef.current.value = ''
    } catch {
      setError(lang === 'ar' ? 'خطأ في الاتصال' : 'Connection error'); setPosting(false)
    }
  }

  async function handleDelete(postId) {
    if (!confirm(lang === 'ar' ? 'حذف هذا المنشور؟' : 'Delete this post?')) return
    const prev = posts
    setPosts(p => p.filter(x => x.id !== postId))
    const res = await fetch(`/api/community/posts?id=${postId}`, { method: 'DELETE' })
    if (!res.ok) setPosts(prev)
  }

  async function handleReact(postId, emoji) {
    const prev = posts
    setPosts(p => p.map(x => {
      if (x.id !== postId) return x
      const reactions = { ...(x.reactions || {}) }
      const arr = reactions[emoji] ? [...reactions[emoji]] : []
      const idx = arr.indexOf(user.username)
      if (idx === -1) arr.push(user.username); else arr.splice(idx, 1)
      if (arr.length) reactions[emoji] = arr; else delete reactions[emoji]
      return { ...x, reactions }
    }))
    setPickerFor(null)
    const res = await fetch(`/api/community/${postId}/like`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ emoji }) })
    if (!res.ok) setPosts(prev)
  }

  async function handleReactComment(postId, commentId, emoji) {
    setPosts(p => p.map(x => {
      if (x.id !== postId) return x
      const comments = (x.comments || []).map(c => {
        if (c.id !== commentId) return c
        const reactions = { ...(c.reactions || {}) }
        const arr = reactions[emoji] ? [...reactions[emoji]] : []
        const idx = arr.indexOf(user.username)
        if (idx === -1) arr.push(user.username); else arr.splice(idx, 1)
        if (arr.length) reactions[emoji] = arr; else delete reactions[emoji]
        return { ...c, reactions }
      })
      return { ...x, comments }
    }))
    setPickerForComment(null)
    await fetch(`/api/community/${postId}/comments/like`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ commentId, emoji }) })
  }

  function toggleComments(postId) {
    setExpanded(s => { const n = new Set(s); n.has(postId) ? n.delete(postId) : n.add(postId); return n })
  }

  async function submitComment(postId) {
    const draft = (commentDrafts[postId] || '').trim()
    if (!draft) return
    playSendSound()
    setCommentBusy(b => ({ ...b, [postId]: true }))
    try {
      const res = await fetch(`/api/community/${postId}/comments`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: draft }),
      })
      const data = await res.json()
      if (res.ok) {
        setPosts(p => p.map(x => x.id === postId ? { ...x, comments: [...(x.comments || []), data.comment] } : x))
        setCommentDrafts(d => ({ ...d, [postId]: '' }))
      }
    } finally {
      setCommentBusy(b => ({ ...b, [postId]: false }))
    }
  }

  async function deleteComment(postId, commentId) {
    const prev = posts
    setPosts(p => p.map(x => x.id === postId ? { ...x, comments: (x.comments || []).filter(c => c.id !== commentId) } : x))
    const res = await fetch(`/api/community/${postId}/comments?commentId=${commentId}`, { method: 'DELETE' })
    if (!res.ok) setPosts(prev)
  }

  return (
    <div className="fade-in">
      <h2 style={{ fontSize: '16px', fontWeight: '800', color: C.white, marginBottom: '16px' }}>
        {lang === 'ar' ? 'مجتمع الطلاب' : 'Student Community'}
      </h2>

      {/* Composer — Lark input-bar style */}
      <div style={{ background: C.surface, border: `1px solid ${C.g20}`, borderRadius: '12px', padding: '10px 14px', marginBottom: '22px' }}>
        <textarea
          value={text} onChange={e => setText(e.target.value)}
          placeholder={lang === 'ar' ? 'شارك نتيجتك أو سؤالك مع المجتمع...' : 'Share your result or question with the community...'}
          rows={text || image ? 3 : 1}
          style={{ width: '100%', background: 'transparent', border: 'none', color: C.white, fontSize: '14px', lineHeight: '1.6', resize: 'none', outline: 'none', fontFamily: 'inherit', padding: 0 }}
        />
        {image && (
          <div style={{ position: 'relative', marginTop: '8px', display: 'inline-block' }}>
            <img src={image} alt="" style={{ maxHeight: '140px', borderRadius: '8px', display: 'block' }} />
            <button type="button" onClick={() => { setImage(null); if (fileRef.current) fileRef.current.value = '' }}
              style={{ position: 'absolute', top: '-8px', insetInlineEnd: '-8px', width: '22px', height: '22px', borderRadius: '50%', background: C.red, color: '#fff', border: 'none', cursor: 'pointer', fontSize: '12px', lineHeight: 1 }}>✕</button>
          </div>
        )}
        {error && <p style={{ color: C.red, fontSize: '12px', marginTop: '6px' }}>{error}</p>}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '8px', paddingTop: '8px', borderTop: `1px solid ${C.g15}` }}>
          <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', color: C.silver, fontSize: '17px' }}>
            🖼️
            <input ref={fileRef} type="file" accept="image/*" onChange={handleImagePick} style={{ display: 'none' }} />
          </label>
          <button onClick={handleSubmit} disabled={posting || (!text.trim() && !image)} style={{
            padding: '6px 18px', borderRadius: '8px', border: 'none',
            background: C.gold, color: C.navy, fontSize: '13px', fontWeight: '800',
            cursor: (posting || (!text.trim() && !image)) ? 'not-allowed' : 'pointer', opacity: (posting || (!text.trim() && !image)) ? 0.6 : 1,
          }}>
            {posting ? (lang === 'ar' ? '...' : '...') : (lang === 'ar' ? 'نشر' : 'Post')}
          </button>
        </div>
      </div>

      {loading ? (
        <p style={{ color: C.silver, fontSize: '13px', textAlign: 'center', padding: '30px 0' }}>{lang === 'ar' ? 'جاري التحميل...' : 'Loading...'}</p>
      ) : posts.length === 0 ? (
        <p style={{ color: C.silver, fontSize: '13px', textAlign: 'center', padding: '30px 0' }}>{lang === 'ar' ? 'لا توجد منشورات بعد — كن أول من يشارك!' : 'No posts yet — be the first to share!'}</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {posts.map((post, i) => {
            const canDelete = post.username === user.username
            const isOpen = expanded.has(post.id)
            const comments = post.comments || []
            const isHovered = hoveredId === post.id
            const toolbar = (
              <div style={{
                position: 'absolute', top: '-34px', insetInlineStart: 0, zIndex: 5,
                display: 'flex', alignItems: 'center', gap: '2px', background: C.surface,
                border: `1px solid ${C.g20}`, borderRadius: '8px', padding: '3px',
                boxShadow: '0 4px 14px rgba(0,0,0,0.35)',
                opacity: isHovered ? 1 : 0.5,
                transition: 'opacity 0.15s',
              }}>
                <button onClick={() => setPickerFor(p => p === post.id ? null : post.id)} style={{ width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'none', border: 'none', cursor: 'pointer', fontSize: '14px', borderRadius: '6px', color: C.silver }}>😊</button>
                <button onClick={() => toggleComments(post.id)} style={{ width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'none', border: 'none', cursor: 'pointer', fontSize: '13px', borderRadius: '6px', color: C.silver }}>↩️</button>
                {canDelete && (
                  <button onClick={() => handleDelete(post.id)} style={{ width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'none', border: 'none', cursor: 'pointer', fontSize: '13px', borderRadius: '6px', color: C.silver }}>🗑️</button>
                )}
              </div>
            )
            return (
              <div key={post.id}>
                <div
                  onMouseEnter={() => setHoveredId(post.id)} onMouseLeave={() => setHoveredId(null)}
                  style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '14px 4px' }}
                >
                  <div style={{ width: '34px', height: '34px', borderRadius: '8px', overflow: 'hidden', background: C.g15, border: `1px solid ${C.g20}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    {post.photo ? <img src={post.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ color: C.gold, fontSize: '12px', fontWeight: '700' }}>{post.avatar}</span>}
                  </div>
                  <div style={{ flex: 1, minWidth: 0, position: 'relative' }}>
                    {toolbar}

                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '7px', marginBottom: '4px' }}>
                      <span style={{ color: C.white, fontSize: '13px', fontWeight: '700' }}>{post.name}</span>
                      {post.role === 'admin' && (
                        <span style={{ fontSize: '10px', background: C.g15, color: C.gold, padding: '1px 7px', borderRadius: '5px', fontWeight: '700' }}>
                          {lang === 'ar' ? 'مدرّب' : 'Coach'}
                        </span>
                      )}
                      <span style={{ color: C.silver, fontSize: '11px' }}>{communityTimeAgo(post.createdAt, lang)}</span>
                    </div>

                    {post.text && <MessageBubble>{post.text}</MessageBubble>}

                    {pickerFor === post.id && <ReactionPicker onPick={emoji => handleReact(post.id, emoji)} />}

                    <ReactionChips reactions={post.reactions} username={user.username} onToggle={emoji => handleReact(post.id, emoji)} />

                    {post.image && (
                      <div style={{ marginTop: '8px', position: 'relative', display: 'inline-block' }}>
                        <div style={{ background: C.navy, borderRadius: '10px', padding: '4px', display: 'inline-block' }}>
                          <img src={post.image} alt="" style={{ maxWidth: '280px', maxHeight: '280px', borderRadius: '7px', display: 'block' }} />
                        </div>
                      </div>
                    )}

                    {comments.length > 0 && (
                      <button onClick={() => toggleComments(post.id)} style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px', background: 'none', border: 'none', cursor: 'pointer', padding: '2px 0' }}>
                        <div style={{ display: 'flex' }}>
                          {comments.slice(0, 3).map((c, ci) => (
                            <div key={c.id} style={{ width: '18px', height: '18px', borderRadius: '5px', overflow: 'hidden', background: C.g15, border: `2px solid ${C.surface}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '8px', color: C.gold, fontWeight: '700', marginInlineStart: ci > 0 ? '-6px' : 0 }}>
                              {c.photo ? <img src={c.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : c.avatar}
                            </div>
                          ))}
                        </div>
                        <span style={{ fontSize: '12px', color: C.silver, fontWeight: '600' }}>
                          {lang === 'ar' ? `${comments.length} ${comments.length === 1 ? 'رد' : 'ردود'}` : `${comments.length} ${comments.length === 1 ? 'reply' : 'replies'}`}
                        </span>
                        <span style={{ fontSize: '11px', color: C.silver, transform: isOpen ? 'rotate(180deg)' : 'none', display: 'inline-block' }}>▾</span>
                      </button>
                    )}

                    {isOpen && (
                      <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {comments.map(c => (
                          <div key={c.id} style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                            <div style={{ width: '26px', height: '26px', borderRadius: '6px', overflow: 'hidden', background: C.g15, border: `1px solid ${C.g20}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                              {c.photo ? <img src={c.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ color: C.gold, fontSize: '10px', fontWeight: '700' }}>{c.avatar}</span>}
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginBottom: '3px' }}>
                                <span style={{ color: C.white, fontSize: '12px', fontWeight: '700' }}>{c.name}</span>
                                <span style={{ color: C.silver, fontSize: '10.5px' }}>{communityTimeAgo(c.createdAt, lang)}</span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <div style={{ background: C.navy, borderRadius: '8px', padding: '6px 11px', fontSize: '12.5px', lineHeight: '1.5', color: C.silver, display: 'inline-block', wordBreak: 'break-word' }}>
                                  {c.text}
                                </div>
                                <button onClick={() => setPickerForComment(p => p === c.id ? null : c.id)} style={{ background: 'none', border: 'none', color: C.silver, cursor: 'pointer', fontSize: '13px', flexShrink: 0, opacity: 0.6 }}>😊</button>
                                {(c.username === user.username || user.role === 'admin') && (
                                  <button onClick={() => deleteComment(post.id, c.id)} style={{ background: 'none', border: 'none', color: C.silver, cursor: 'pointer', fontSize: '11px', flexShrink: 0 }}>✕</button>
                                )}
                              </div>
                              {pickerForComment === c.id && <ReactionPicker onPick={emoji => handleReactComment(post.id, c.id, emoji)} />}
                              <ReactionChips reactions={c.reactions} username={user.username} onToggle={emoji => handleReactComment(post.id, c.id, emoji)} />
                            </div>
                          </div>
                        ))}
                        <div style={{ display: 'flex', gap: '8px', marginInlineStart: '34px' }}>
                          <input
                            value={commentDrafts[post.id] || ''}
                            onChange={e => setCommentDrafts(d => ({ ...d, [post.id]: e.target.value }))}
                            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); submitComment(post.id) } }}
                            placeholder={lang === 'ar' ? 'اكتب رداً...' : 'Write a reply...'}
                            style={{ flex: 1, background: C.navy, border: `1px solid ${C.g20}`, borderRadius: '8px', padding: '7px 11px', color: C.white, fontSize: '12.5px', outline: 'none' }}
                          />
                          <button onClick={() => submitComment(post.id)} disabled={commentBusy[post.id]} style={{ background: C.g15, border: `1px solid ${C.g20}`, borderRadius: '8px', padding: '7px 13px', color: C.gold, fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}>
                            {lang === 'ar' ? 'إرسال' : 'Send'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                {i < posts.length - 1 && <div style={{ height: '1px', background: C.g15, margin: '0 4px' }} />}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ─── Profile View ──────────────────────────────────────────────────────────
function ProfileView({ user, lang, COURSES_DATA, onUserUpdate }) {
  const C = usePalette()
  const [photo,   setPhoto]   = useState(user.photo   || '')
  const [name,    setName]    = useState(user.name    || '')
  const [phone,   setPhone]   = useState(user.phone   || '')
  const [gender,  setGender]  = useState(user.gender  || '')
  const [saving,  setSaving]  = useState(false)
  const [saved,   setSaved]   = useState(false)
  const [error,   setError]   = useState('')
  const fileRef = useRef(null)
  const [pwCurrent, setPwCurrent] = useState('')
  const [pwNew,     setPwNew]     = useState('')
  const [pwSaving,  setPwSaving]  = useState(false)
  const [pwMsg,     setPwMsg]     = useState({ text: '', type: '' })

  async function handlePasswordChange(e) {
    e.preventDefault()
    setPwSaving(true); setPwMsg({ text: '', type: '' })
    const res = await fetch('/api/user/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: pwCurrent, newPassword: pwNew }),
    })
    const data = await res.json()
    setPwSaving(false)
    if (res.ok) {
      setPwMsg({ text: lang === 'ar' ? '✅ تم تغيير كلمة المرور بنجاح' : '✅ Password changed successfully', type: 'success' })
      setPwCurrent(''); setPwNew('')
    } else {
      setPwMsg({ text: data.error || (lang === 'ar' ? 'حدث خطأ' : 'Error'), type: 'error' })
    }
  }

  const courseIds = COURSES_DATA?.[user.allowedCourse]?.lessons || []
  const completed = courseIds.filter(id => user.progress[id]).length
  const courseMeta = COURSES_DATA?.[user.allowedCourse]
  const cName = courseMeta ? (lang === 'ar' ? courseMeta.nameAr : courseMeta.nameEn) : '—'

  function handleFileChange(e) {
    const file = e.target.files[0]
    if (!file) return
    if (file.size > 8 * 1024 * 1024) {
      setError(lang === 'ar' ? 'الصورة كبيرة جداً (الحد الأقصى 8MB)' : 'Image too large (max 8MB)')
      return
    }
    const reader = new FileReader()
    reader.onload = ev => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const SIZE = 220
        canvas.width = SIZE; canvas.height = SIZE
        const ctx = canvas.getContext('2d')
        // Square center-crop
        const min = Math.min(img.width, img.height)
        const sx = (img.width  - min) / 2
        const sy = (img.height - min) / 2
        ctx.drawImage(img, sx, sy, min, min, 0, 0, SIZE, SIZE)
        setPhoto(canvas.toDataURL('image/jpeg', 0.78))
        setError('')
      }
      img.src = ev.target.result
    }
    reader.readAsDataURL(file)
  }

  async function handleSave() {
    setSaving(true); setError(''); setSaved(false)
    try {
      const res = await fetch('/api/user/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, gender, photo }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || (lang === 'ar' ? 'حدث خطأ' : 'Error')); return }
      setSaved(true)
      onUserUpdate({ name, phone, gender, photo })
      setTimeout(() => setSaved(false), 3000)
    } catch {
      setError(lang === 'ar' ? 'خطأ في الاتصال' : 'Connection error')
    } finally {
      setSaving(false)
    }
  }

  const inputStyle = {
    width: '100%', background: C.navy, border: `1px solid ${C.lk30}`,
    borderRadius: '12px', padding: '12px 16px', color: C.white,
    fontSize: '14px', outline: 'none', boxSizing: 'border-box',
    transition: 'border 0.2s',
  }

  return (
    <div style={{ maxWidth: '640px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>

      {/* ── Header card ── */}
      <div style={{ background: C.surface, borderRadius: '20px', padding: '32px', border: `1px solid ${C.g20}`, textAlign: 'center' }}>
        {/* Avatar */}
        <div style={{ position: 'relative', display: 'inline-block', marginBottom: '16px' }}>
          <div
            onClick={() => fileRef.current?.click()}
            style={{
              width: '100px', height: '100px', borderRadius: '50%',
              background: C.g20, border: `3px solid ${C.gold}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto', cursor: 'pointer', overflow: 'hidden',
              boxShadow: `0 0 20px rgba(74,222,128,0.25)`,
            }}
          >
            {photo
              ? <img src={photo} alt="avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              : <span style={{ fontSize: '40px' }}>{gender === 'female' ? '👩' : '👨'}</span>
            }
          </div>
          {/* Edit badge */}
          <div
            onClick={() => fileRef.current?.click()}
            style={{
              position: 'absolute', bottom: 0, left: 0,
              width: '28px', height: '28px', borderRadius: '50%',
              background: C.gold, border: `2px solid ${C.surface}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', fontSize: '13px',
            }}
          >✎</div>
          <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleFileChange} />
        </div>

        <p style={{ color: C.silver, fontSize: '12px', marginBottom: '16px' }}>
          {lang === 'ar' ? 'اضغط على الصورة لتغييرها' : 'Click image to change it'}
        </p>

        <h2 style={{ fontSize: '22px', fontWeight: '900', color: C.white, marginBottom: '4px' }}>{user.name}</h2>
        <p style={{ color: C.silver, fontSize: '13px', marginBottom: '20px' }}>{cName}</p>

        <div style={{ display: 'flex', justifyContent: 'center', gap: '32px' }}>
          {[
            [String(completed), lang === 'ar' ? 'دروس مكتملة' : 'Lessons'],
            [user.lastActiveAt && new Date().toISOString().split('T')[0] === user.lastActiveAt ? `🔥 ${Object.values(user.progress||{}).filter(Boolean).length || 1}` : '—', lang === 'ar' ? 'يوم نشاط' : 'Streak'],
            ['1',               lang === 'ar' ? 'دورة نشطة'    : 'Course'],
          ].map(([val, lbl], i) => (
            <div key={i} style={{ textAlign: 'center' }}>
              <p style={{ color: C.gold, fontWeight: '900', fontSize: '20px', marginBottom: '4px' }}>{val}</p>
              <p style={{ color: C.silver, fontSize: '11px' }}>{lbl}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── Edit Form ── */}
      <div style={{ background: C.surface, borderRadius: '20px', padding: '24px', border: `1px solid ${C.g20}` }}>
        <h3 style={{ color: C.white, fontWeight: '800', fontSize: '15px', marginBottom: '20px' }}>
          {lang === 'ar' ? 'تعديل المعلومات' : 'Edit Information'}
        </h3>

        {error && (
          <div style={{ background: 'rgba(252,129,129,0.1)', border: '1px solid rgba(252,129,129,0.3)', borderRadius: '10px', padding: '10px 14px', color: C.red, fontSize: '13px', marginBottom: '16px' }}>
            ⚠️ {error}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

          {/* Username (read-only) */}
          <div>
            <label style={{ display: 'block', color: C.silver, fontSize: '12px', marginBottom: '6px' }}>
              {lang === 'ar' ? 'اسم المستخدم' : 'Username'}
            </label>
            <div style={{ ...inputStyle, color: C.silver, cursor: 'not-allowed', border: `1px solid rgba(74,85,104,0.2)` }}>
              {user.username}
            </div>
          </div>

          {/* Full Name */}
          <div>
            <label style={{ display: 'block', color: C.silver, fontSize: '12px', marginBottom: '6px' }}>
              {lang === 'ar' ? 'الاسم الكامل' : 'Full Name'}
            </label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              style={{ ...inputStyle, direction: 'rtl' }}
              placeholder={lang === 'ar' ? 'اكتب اسمك الكامل' : 'Enter your full name'}
            />
          </div>

          {/* Phone */}
          <div>
            <label style={{ display: 'block', color: C.silver, fontSize: '12px', marginBottom: '6px' }}>
              {lang === 'ar' ? 'رقم الهاتف' : 'Phone Number'}
            </label>
            <input
              type="tel"
              value={phone}
              onChange={e => setPhone(e.target.value)}
              style={{ ...inputStyle, direction: 'ltr', textAlign: lang === 'ar' ? 'right' : 'left' }}
              placeholder="+962 7X XXX XXXX"
            />
          </div>

          {/* Gender */}
          <div>
            <label style={{ display: 'block', color: C.silver, fontSize: '12px', marginBottom: '10px' }}>
              {lang === 'ar' ? 'الجنس' : 'Gender'}
            </label>
            <div style={{ display: 'flex', gap: '12px' }}>
              {[
                { value: 'male',   ar: 'ذكر',  en: 'Male',   icon: '👨' },
                { value: 'female', ar: 'أنثى', en: 'Female', icon: '👩' },
              ].map(opt => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setGender(opt.value)}
                  style={{
                    flex: 1, padding: '14px', borderRadius: '14px', cursor: 'pointer',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px',
                    background: gender === opt.value ? C.g15 : C.navy,
                    border: `2px solid ${gender === opt.value ? C.gold : C.lk30}`,
                    color: gender === opt.value ? C.gold : C.silver,
                    transition: 'all 0.2s',
                  }}
                >
                  <span style={{ fontSize: '28px' }}>{opt.icon}</span>
                  <span style={{ fontSize: '13px', fontWeight: '700' }}>
                    {lang === 'ar' ? opt.ar : opt.en}
                  </span>
                  {gender === opt.value && (
                    <span style={{ fontSize: '11px', color: C.gold }}>✓ {lang === 'ar' ? 'محدد' : 'Selected'}</span>
                  )}
                </button>
              ))}
            </div>
          </div>

        </div>

        {/* Save button */}
        <button
          onClick={handleSave}
          disabled={saving}
          style={{
            width: '100%', padding: '14px', borderRadius: '14px', border: 'none',
            background: saved
              ? `linear-gradient(135deg, ${C.emerald}, #27ae60)`
              : `linear-gradient(135deg, ${C.gold}, ${C.goldD})`,
            color: saved ? '#fff' : C.navy,
            fontSize: '15px', fontWeight: '900', cursor: saving ? 'not-allowed' : 'pointer',
            marginTop: '20px', opacity: saving ? 0.75 : 1, transition: 'all 0.3s',
            boxShadow: `0 4px 20px ${saved ? 'rgba(46,204,113,0.3)' : 'rgba(74,222,128,0.25)'}`,
          }}
        >
          {saving
            ? (lang === 'ar' ? '⏳ جاري الحفظ...' : '⏳ Saving...')
            : saved
            ? (lang === 'ar' ? '✅ تم الحفظ بنجاح!' : '✅ Saved!')
            : (lang === 'ar' ? 'حفظ التغييرات' : 'Save Changes')
          }
        </button>

      </div>

      {/* ── Change Password ── */}
      <div style={{ background: C.surface, borderRadius: '20px', padding: '24px', border: `1px solid ${C.g20}` }}>
        <h3 style={{ color: C.white, fontWeight: '800', fontSize: '15px', marginBottom: '18px' }}>
          🔑 {lang === 'ar' ? 'تغيير كلمة المرور' : 'Change Password'}
        </h3>
        {pwMsg.text && (
          <div style={{ padding: '10px 14px', borderRadius: '10px', marginBottom: '14px', fontSize: '13px', fontWeight: '600', background: pwMsg.type === 'error' ? 'rgba(252,129,129,0.1)' : 'rgba(46,204,113,0.1)', border: `1px solid ${pwMsg.type === 'error' ? 'rgba(252,129,129,0.3)' : 'rgba(46,204,113,0.3)'}`, color: pwMsg.type === 'error' ? C.red : C.emerald }}>
            {pwMsg.text}
          </div>
        )}
        <form onSubmit={handlePasswordChange} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <label style={{ display: 'block', color: C.silver, fontSize: '12px', marginBottom: '6px' }}>{lang === 'ar' ? 'كلمة المرور الحالية' : 'Current Password'}</label>
            <input type="password" value={pwCurrent} required onChange={e => setPwCurrent(e.target.value)} style={{ width: '100%', background: C.navy, border: `1px solid ${C.lk30}`, borderRadius: '12px', padding: '12px 16px', color: C.white, fontSize: '14px', outline: 'none', boxSizing: 'border-box' }} />
          </div>
          <div>
            <label style={{ display: 'block', color: C.silver, fontSize: '12px', marginBottom: '6px' }}>{lang === 'ar' ? 'كلمة المرور الجديدة (6 أحرف على الأقل)' : 'New Password (min 6 characters)'}</label>
            <input type="password" value={pwNew} required minLength={6} onChange={e => setPwNew(e.target.value)} style={{ width: '100%', background: C.navy, border: `1px solid ${C.lk30}`, borderRadius: '12px', padding: '12px 16px', color: C.white, fontSize: '14px', outline: 'none', boxSizing: 'border-box' }} />
          </div>
          <button type="submit" disabled={pwSaving} style={{ padding: '12px', background: `linear-gradient(135deg,${C.gold},${C.goldD})`, border: 'none', borderRadius: '12px', color: C.navy, fontSize: '14px', fontWeight: '900', cursor: pwSaving ? 'not-allowed' : 'pointer', opacity: pwSaving ? 0.7 : 1 }}>
            {pwSaving ? '⏳...' : (lang === 'ar' ? 'تغيير كلمة المرور' : 'Change Password')}
          </button>
        </form>
      </div>
    </div>
  )
}

// ─── Confetti & Celebrations (unchanged) ──────────────────────────────────
const CONFETTI_COLORS = ['#C9A84C','#E8C96A','#F0EAF5','#2ECC71','#A0AEC0','#B794F4','#FC8181']

function Confetti({ intensity = 80 }) {
  const particles = useMemo(() => Array.from({ length: intensity }, (_, i) => ({
    id: i, x: Math.random() * 100, delay: Math.random() * 1.6,
    duration: 1.8 + Math.random() * 1.4, color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    size: 6 + Math.random() * 9, circle: Math.random() > 0.5,
  })), [intensity])
  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 9998, overflow: 'hidden' }}>
      {particles.map(p => (
        <div key={p.id} style={{
          position: 'absolute', left: `${p.x}%`, top: '-20px', width: p.size, height: p.size,
          background: p.color, borderRadius: p.circle ? '50%' : '2px',
          animation: `confettiFall ${p.duration}s ${p.delay}s ease-in forwards`,
        }} />
      ))}
    </div>
  )
}

function LessonCelebration({ lang, isLast, onNext, onBack }) {
  const C = usePalette()
  const OVL = buildOVL(C)
  return (
    <>
      <Confetti intensity={60} />
      <div style={OVL.overlay}>
        <div style={OVL.modal} className="bounce-in">
          <div style={OVL.celebIcon} className="float">🎉</div>
          <h2 style={OVL.celebTitle}>{t(lang, 'lessonCelebTitle')}</h2>
          <p style={OVL.celebMsg}>{t(lang, 'lessonCelebMsg')}</p>
          <div style={{ display: 'flex', gap: '12px', flexDirection: 'column', marginTop: '1.5rem' }}>
            {!isLast && <button onClick={onNext} style={OVL.primaryBtn}>{t(lang, 'nextLessonBtn')}</button>}
            <button onClick={onBack} style={OVL.secondaryBtn}>{t(lang, 'backToLessonsBtn')}</button>
          </div>
        </div>
      </div>
    </>
  )
}

function CourseCompletion({ lang, user, courseData, onViewCert, onBack }) {
  const C = usePalette()
  const OVL = buildOVL(C)
  return (
    <>
      <Confetti intensity={120} />
      <div style={OVL.overlay}>
        <div style={{ ...OVL.modal, maxWidth: '480px', textAlign: 'center', padding: '3rem 2rem' }} className="bounce-in">
          <div style={{ fontSize: '80px', marginBottom: '1rem' }} className="float">🏆</div>
          <h2 style={{ fontSize: '28px', fontWeight: '900', color: C.gold, marginBottom: '8px' }}>{t(lang, 'courseCompleted')}</h2>
          <p style={{ fontSize: '16px', fontWeight: '600', color: C.white, marginBottom: '6px' }}>{t(lang, 'congratulations')}, {user.name.split(' ')[0]}!</p>
          <p style={{ fontSize: '14px', color: C.w40, marginBottom: '2rem' }}>{t(lang, 'courseCompletedMsg')}</p>
          <button onClick={onViewCert} style={{ ...OVL.primaryBtn, marginBottom: '12px' }}>{t(lang, 'viewCertificate')}</button>
          <button onClick={onBack} style={OVL.secondaryBtn}>{t(lang, 'backToCoursesBtn')}</button>
        </div>
      </div>
    </>
  )
}

function Certificate({ lang, user, courseData, onClose }) {
  const C = usePalette()
  const CERT = buildCERT(C)
  const date = new Date().toLocaleDateString(lang === 'ar' ? 'ar-JO' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  const courseName = lang === 'ar' ? courseData.nameAr : courseData.nameEn
  return (
    <div style={CERT.overlay}>
      <div style={CERT.backdrop} onClick={onClose} />
      <div style={CERT.wrapper} className="fade-in">
        <div id="certificate-print-area" style={CERT.paper}>
          <div style={CERT.outerBorder}>
            <div style={CERT.innerBorder}>
              <div style={CERT.topDeco}><div style={CERT.decoLine} /><span style={CERT.decoStar}>✦</span><div style={CERT.decoLine} /></div>
              <div style={CERT.platformName}>BASHAR AL-ASALI</div>
              <div style={CERT.platformSub}>EBAY ACADEMY</div>
              <div style={CERT.divider} />
              <p style={CERT.certLabel}>{t(lang, 'certificateTitle')}</p>
              <div style={CERT.dividerThin} />
              <p style={{ ...CERT.bodyText, fontSize: '14px' }}>{t(lang, 'certifiedText')}</p>
              <div style={CERT.studentName}>{user.name}</div>
              <p style={{ ...CERT.bodyText, fontSize: '14px', marginTop: '10px' }}>{t(lang, 'completedCourse')}</p>
              <div style={CERT.courseName}>{courseName}</div>
              <div style={CERT.hoursBox}><span style={CERT.hoursText}>⏱ {t(lang, 'totalHoursLabel')}</span></div>
              <div style={CERT.divider} />
              <div style={CERT.footer}>
                <div style={CERT.footerItem}>
                  <div style={CERT.footerLabel}>{t(lang, 'certDate')}</div>
                  <div style={CERT.footerValue}>{date}</div>
                </div>
                <div style={CERT.footerSeal}>
                  <div style={CERT.sealCircle}><span style={{ fontSize: '22px' }}>🏆</span></div>
                </div>
                <div style={CERT.footerItem}>
                  <div style={CERT.footerLabel}>{t(lang, 'issuedBy')}</div>
                  <div style={{ ...CERT.footerValue, fontSize: '10px' }}>COACHBASHARALASALI</div>
                </div>
              </div>
              <div style={{ ...CERT.topDeco, marginTop: '20px' }}><div style={CERT.decoLine} /><span style={CERT.decoStar}>✦</span><div style={CERT.decoLine} /></div>
            </div>
          </div>
        </div>
        <div style={CERT.actions}>
          <button onClick={() => window.print()} style={CERT.printBtn}>{t(lang, 'printCert')}</button>
          <button onClick={onClose} style={CERT.closeBtn}>{t(lang, 'closeCert')}</button>
        </div>
      </div>
    </div>
  )
}

// ─── Main Dashboard ────────────────────────────────────────────────────────
export default function Dashboard({ initialUser }) {
  const router = useRouter()
  const { lang, setLang } = useLang()
  const { theme, toggleTheme } = useTheme()
  const C = theme === 'light' ? C_LIGHT : C_DARK
  const BTN = buildBTN(C)
  const VID = buildVID(C)
  const [user, setUser]           = useState(initialUser)
  const [lessons, setLessons]     = useState([])
  const [view, setView]           = useState('courses')
  const [selectedCourse, setSelectedCourse] = useState(null)
  const [activeLesson, setActiveLesson]     = useState(null)
  const [videoUrl, setVideoUrl]             = useState(null)
  const [videoLoading, setVideoLoading]     = useState(false)
  const [videoError, setVideoError]         = useState(null)
  const [videoSpeed, setVideoSpeed]         = useState(1)
  const videoRef = useRef(null)
  const [quiz, setQuiz]                     = useState(null)
  const [quizStep, setQuizStep]             = useState(0)
  const [quizAnswers, setQuizAnswers]       = useState([])
  const [quizResult, setQuizResult]         = useState(null)
  const [showLessonCeleb, setShowLessonCeleb]   = useState(false)
  const [showCompletion, setShowCompletion]     = useState(false)
  const [showCertificate, setShowCertificate]   = useState(false)
  const [celebNextIdx, setCelebNextIdx]         = useState(null)
  const [COURSES_DATA, setCoursesData]          = useState(null)
  const [sidebarOpen, setSidebarOpen]           = useState(false)
  const [desktopCollapsed, setDesktopCollapsed] = useState(false)
  const [lessonSearch, setLessonSearch]         = useState('')

  useEffect(() => {
    fetch('/api/lessons').then(r => r.json()).then(d => setLessons(d.lessons || []))
    import('../lib/db').then(m => setCoursesData(m.COURSES))
  }, [])

  // ── منع تنزيل الصفحة والفيديو عبر الكيبورد ──
  useEffect(() => {
    const block = e => {
      if ((e.ctrlKey || e.metaKey) && ['s','S','u','U'].includes(e.key)) e.preventDefault()
    }
    document.addEventListener('keydown', block)
    return () => document.removeEventListener('keydown', block)
  }, [])

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.push('/')
  }

  const courseLessons = useMemo(() => {
    if (!COURSES_DATA || !selectedCourse || !lessons.length) return []
    return lessons.filter(l => (COURSES_DATA[selectedCourse]?.lessons || []).includes(l.id))
  }, [COURSES_DATA, selectedCourse, lessons])

  const courseDone  = courseLessons.filter(l => user.progress[l.id]).length
  const courseTotal = courseLessons.length
  const coursePct   = courseTotal ? Math.round((courseDone / courseTotal) * 100) : 0

  // Allowed course lessons (for stats)
  const allowedLessons = useMemo(() => {
    if (!COURSES_DATA || !lessons.length) return []
    return lessons.filter(l => (COURSES_DATA[user.allowedCourse]?.lessons || []).includes(l.id))
  }, [COURSES_DATA, lessons, user.allowedCourse])

  const allowedPct = allowedLessons.length
    ? Math.round((allowedLessons.filter(l => user.progress[l.id]).length / allowedLessons.length) * 100)
    : 0

  // Last accessible lesson for "continue" button
  const lastLesson = useMemo(() => {
    if (!allowedLessons.length) return null
    const lastCompleted = [...allowedLessons].reverse().find(l => user.progress[l.id])
    if (!lastCompleted) return allowedLessons[0]
    const idx = allowedLessons.findIndex(l => l.id === lastCompleted.id)
    return allowedLessons[idx + 1] || lastCompleted
  }, [allowedLessons, user.progress])

  function canAccess(lesson, indexInCourse) {
    if (indexInCourse === 0) return true
    const prev = courseLessons[indexInCourse - 1]
    return prev && user.progress[prev.id]
  }

  async function openLesson(lesson, indexInCourse) {
    if (indexInCourse !== undefined && !canAccess(lesson, indexInCourse)) return
    // If coming from welcome banner, set course first
    if (!selectedCourse) {
      setSelectedCourse(user.allowedCourse)
    }
    setActiveLesson(lesson)
    setVideoUrl(null)
    setVideoError(null)
    setVideoLoading(true)
    setView('lesson')
    try {
      const res = await fetch(`/api/lessons/${lesson.id}/video`)
      const data = await res.json()
      if (res.ok) {
        setVideoUrl(data.videoUrl)
      } else {
        if (res.status === 401) { router.push('/login'); return }
        setVideoError(data.error || 'تعذّر تحميل الفيديو')
      }
    } catch {
      setVideoError('خطأ في الشبكة — تحقق من اتصالك بالإنترنت')
    }
    setVideoLoading(false)
  }

  async function markComplete() {
    await fetch(`/api/lessons/${activeLesson.id}/complete`, { method: 'POST' })
    const newProgress = { ...user.progress, [activeLesson.id]: true }
    setUser(u => ({ ...u, progress: newProgress }))
    const res = await fetch(`/api/quiz/${activeLesson.id}`)
    if (res.ok) {
      const data = await res.json()
      setQuiz(data.quiz); setQuizStep(0); setQuizAnswers([]); setQuizResult(null)
      setView('quiz')
    } else {
      triggerLessonCelebration(newProgress)
    }
  }

  function triggerLessonCelebration(progress) {
    const idx = courseLessons.findIndex(l => l.id === activeLesson.id)
    setCelebNextIdx(idx + 1 < courseLessons.length ? idx + 1 : null)
    const courseIds = COURSES_DATA?.[selectedCourse]?.lessons || []
    if (courseIds.every(id => progress[id])) setShowCompletion(true)
    else setShowLessonCeleb(true)
  }

  async function submitAnswer(answerIdx) {
    const newAnswers = [...quizAnswers, answerIdx]
    setQuizAnswers(newAnswers)
    if (newAnswers.length === quiz.questions.length) {
      const res = await fetch(`/api/quiz/${activeLesson.id}/submit`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: newAnswers })
      })
      const data = await res.json()
      setQuizResult(data)
      setUser(u => ({ ...u, quizScores: { ...u.quizScores, [activeLesson.id]: data.score } }))
      setView('quizResult')
      triggerLessonCelebration({ ...user.progress, [activeLesson.id]: true })
    } else {
      setQuizStep(quizStep + 1)
    }
  }

  const courseData = COURSES_DATA?.[selectedCourse]

  function handleUserUpdate(updates) {
    setUser(u => ({ ...u, ...updates }))
  }

  // Breadcrumb label
  const breadcrumb = view === 'profile'
    ? (lang === 'ar' ? 'ملفي الشخصي' : 'Profile')
    : view === 'community' ? (lang === 'ar' ? 'مجتمع الطلاب' : 'Community')
    : view === 'lessons' ? (lang === 'ar' ? 'قائمة الدروس' : 'Lessons')
    : view === 'lesson'  ? (lang === 'ar' ? 'مشاهدة الدرس' : 'Watch Lesson')
    : view === 'quiz' || view === 'quizResult' ? (lang === 'ar' ? 'الاختبار' : 'Quiz')
    : (lang === 'ar' ? 'لوحة التحكم' : 'Dashboard')

  return (
    <PaletteCtx.Provider value={C}>
    <>
      <Head>
        <title>{lang === 'ar' ? 'لوحة الطالب — بشار العسلي' : 'Student Dashboard — Bashar Al-Asali'}</title>
        <meta name="robots" content="noindex" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=El+Messiri:wght@600;700&family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet" />
      </Head>

      {/* Overlays */}
      {showLessonCeleb && (
        <LessonCelebration lang={lang} isLast={celebNextIdx === null}
          onNext={() => { setShowLessonCeleb(false); if (celebNextIdx !== null) openLesson(courseLessons[celebNextIdx], celebNextIdx); else setView('lessons') }}
          onBack={() => { setShowLessonCeleb(false); setView('lessons') }}
        />
      )}
      {showCompletion && !showCertificate && (
        <CourseCompletion lang={lang} user={user} courseData={courseData || {}}
          onViewCert={() => { setShowCompletion(false); setShowCertificate(true) }}
          onBack={() => { setShowCompletion(false); setView('courses'); setSelectedCourse(null) }}
        />
      )}
      {showCertificate && (
        <Certificate lang={lang} user={user} courseData={courseData || {}}
          onClose={() => { setShowCertificate(false); setView('courses'); setSelectedCourse(null) }}
        />
      )}

      <style jsx global>{`
        /* ── Luxury scrollbar ── */
        ::-webkit-scrollbar { width: 5px; height: 5px }
        ::-webkit-scrollbar-track { background: transparent }
        ::-webkit-scrollbar-thumb { background: rgba(74,222,128,0.28); border-radius: 999px }
        ::-webkit-scrollbar-thumb:hover { background: rgba(74,222,128,0.48) }
        /* ── Ambient body glow ── */
        body::before { content:""; position:fixed; inset:0; pointer-events:none; z-index:0;
          background: radial-gradient(ellipse 70% 50% at 50% -5%, rgba(74,222,128,0.06), transparent) }
        /* ── Mobile layout ── */
        @media (max-width: 720px) {
          .dash-sidebar > aside { width: 240px !important; transform: translateX(100%); transition: transform 0.3s; }
          .dash-sidebar.open > aside { transform: translateX(0); }
          .dash-main { margin-right: 0 !important; }
          .dash-stats-grid { grid-template-columns: 1fr 1fr !important; }
          .dash-milestones { flex-wrap: wrap; gap: 12px !important; justify-content: center !important; }
          .dash-hamburger { display: flex !important; }
          .quiz-opts button { min-height: 52px; }
          .dash-content-pad { padding: 16px 14px 32px !important; }
        }
      `}</style>

      {/* Page Layout */}
      <div style={{ minHeight: '100vh', background: C.navy }}>
        {/* Mobile overlay */}
        {sidebarOpen && (
          <div onClick={() => setSidebarOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 39 }} />
        )}

        {/* Sidebar */}
        <div className={`dash-sidebar${sidebarOpen ? ' open' : ''}`} style={{ position: 'fixed', right: 0, top: 0, height: '100%', zIndex: 40 }}>
          <Sidebar
            user={user} view={view}
            setView={(v) => { setView(v); setSelectedCourse(v === 'courses' ? null : selectedCourse); setSidebarOpen(false); setDesktopCollapsed(true) }}
            onLogout={logout} lang={lang}
            collapsed={desktopCollapsed} onToggleCollapse={() => setDesktopCollapsed(c => !c)}
          />
        </div>

        {/* Main Content — offset right for sidebar */}
        <div className="dash-main" style={{ marginRight: desktopCollapsed ? '72px' : '240px', minHeight: '100vh', display: 'flex', flexDirection: 'column', transition: 'margin-right 0.2s' }}>

          {/* Subscription expiry warning */}
          {user.subscriptionType === 'monthly' && user.subscriptionExpiry && (() => {
            const days = Math.ceil((new Date(user.subscriptionExpiry) - new Date()) / 86400000)
            if (days > 7) return null
            return (
              <div style={{ background: days < 0 ? 'rgba(252,129,129,0.12)' : 'rgba(239,159,39,0.12)', borderBottom: `1px solid ${days < 0 ? 'rgba(252,129,129,0.3)' : 'rgba(239,159,39,0.3)'}`, padding: '10px 28px', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px', fontWeight: '600' }}>
                <span>{days < 0 ? '🔴' : '⚠️'}</span>
                <span style={{ color: days < 0 ? C.red : '#F6AD55' }}>
                  {days < 0
                    ? (lang === 'ar' ? 'انتهى اشتراكك — تواصل مع الإدارة للتجديد' : 'Subscription expired — contact admin to renew')
                    : (lang === 'ar' ? `ينتهي اشتراكك بعد ${days} ${days === 1 ? 'يوم' : 'أيام'} — ${user.subscriptionExpiry}` : `Subscription expires in ${days} day${days !== 1 ? 's' : ''} — ${user.subscriptionExpiry}`)
                  }
                </span>
              </div>
            )
          })()}

          {/* Top Header */}
          <header style={{
            position: 'sticky', top: 0, zIndex: 30,
            background: theme === 'light' ? 'rgba(242,247,240,0.93)' : 'rgba(10,15,10,0.85)', backdropFilter: 'blur(16px)',
            borderBottom: `1px solid rgba(74,222,128,0.1)`,
            padding: '0 20px', height: '56px',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: C.silver }}>
              <button className="dash-hamburger" onClick={() => setSidebarOpen(o => !o)} style={{ display: 'none', background: 'none', border: `1px solid ${C.lk30}`, borderRadius: '8px', color: C.gold, padding: '6px 10px', cursor: 'pointer', fontSize: '16px', marginLeft: '6px' }}>☰</button>
              <span style={{ cursor: 'pointer', color: C.silver }} onClick={() => setView('courses')}>{lang === 'ar' ? 'الرئيسية' : 'Home'}</span>
              <span>/</span>
              <span style={{ color: C.gold, fontWeight: '700' }}>{breadcrumb}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button onClick={toggleTheme} title={theme === 'dark' ? 'Light mode' : 'Dark mode'} style={{
                padding: '5px 10px', borderRadius: '8px', border: `1px solid ${C.g30}`,
                background: 'transparent', fontSize: '15px', cursor: 'pointer', lineHeight: 1,
              }}>
                {theme === 'dark' ? '☀️' : '🌙'}
              </button>
              <button onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} style={{
                padding: '5px 14px', borderRadius: '8px', border: `1px solid ${C.g30}`,
                background: 'transparent', color: C.gold, fontSize: '12px', fontWeight: '700', cursor: 'pointer',
              }}>
                {lang === 'ar' ? 'EN' : 'AR'}
              </button>
            </div>
          </header>

          {/* Page Content */}
          <div className="dash-content-pad" style={{ flex: 1, padding: '28px 28px 40px' }}>

            {/* ── COURSES VIEW ── */}
            {view === 'courses' && COURSES_DATA && (
              <div className="fade-in">
                <WelcomeBanner user={user} lang={lang} lastLesson={lastLesson}
                  onContinue={() => { if (lastLesson) { setSelectedCourse(user.allowedCourse); openLesson(lastLesson, undefined) } }}
                />
                <LearnerStats user={user} lang={lang} COURSES_DATA={COURSES_DATA} />
                <ProgressMilestones progress={allowedPct} lang={lang} />

                <h2 style={{ fontSize: '16px', fontWeight: '800', color: C.white, marginBottom: '16px' }}>
                  {lang === 'ar' ? 'دوراتك' : 'Your Courses'}
                </h2>

                {Object.values(COURSES_DATA).map(course => {
                  const isAllowed = user.allowedCourse === course.id
                  const name = lang === 'ar' ? course.nameAr : course.nameEn
                  const desc = lang === 'ar' ? course.descAr : course.descEn
                  const cIds = course.lessons
                  const done = cIds.filter(id => user.progress[id]).length
                  const pct  = cIds.length ? Math.round((done / cIds.length) * 100) : 0
                  return (
                    <div key={course.id} onClick={() => isAllowed && (setSelectedCourse(course.id), setView('lessons'))}
                      style={{
                        position: 'relative', borderRadius: '18px', overflow: 'hidden',
                        border: `1px solid ${isAllowed ? C.g30 : 'rgba(74,85,104,0.3)'}`,
                        marginBottom: '14px', transition: 'all 0.25s',
                        cursor: isAllowed ? 'pointer' : 'not-allowed',
                        opacity: isAllowed ? 1 : 0.6,
                        boxShadow: isAllowed ? '0 4px 24px rgba(74,222,128,0.08)' : 'none',
                      }}>
                      {/* Locked overlay */}
                      {!isAllowed && (
                        <div style={{
                          position: 'absolute', inset: 0, zIndex: 10,
                          background: 'rgba(10,15,10,0.55)', backdropFilter: 'blur(2px)',
                          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '10px'
                        }}>
                          <div style={{ width: '52px', height: '52px', borderRadius: '50%', background: 'rgba(74,85,104,0.4)', border: `2px solid ${C.locked}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px' }}>🔒</div>
                          <p style={{ color: C.silver, fontSize: '12px', textAlign: 'center', maxWidth: '200px', lineHeight: 1.5 }}>
                            {lang === 'ar' ? 'هذه الدورة غير مفعّلة في حسابك' : 'This course is not activated for your account'}
                          </p>
                        </div>
                      )}
                      {/* Card content */}
                      <div style={{ padding: '20px', background: C.surface, filter: isAllowed ? 'none' : 'grayscale(40%)' }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
                          <div style={{
                            width: '54px', height: '54px', borderRadius: '14px', flexShrink: 0,
                            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '26px',
                            background: isAllowed ? C.g10 : 'rgba(74,85,104,0.2)',
                            border: `1px solid ${isAllowed ? C.g30 : 'rgba(74,85,104,0.3)'}`,
                          }}>{course.icon}</div>
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '15px', fontWeight: '700', color: isAllowed ? C.white : C.silver }}>{name}</span>
                              {isAllowed && <span style={{ fontSize: '10px', background: C.g10, color: C.gold, padding: '3px 10px', borderRadius: '20px', border: `1px solid ${C.g30}`, fontWeight: '700' }}>
                                ✓ {lang === 'ar' ? 'مفعّل' : 'Active'}
                              </span>}
                              {isAllowed && <span style={{ fontSize: '10px', background: 'rgba(46,204,113,0.1)', color: C.emerald, padding: '3px 10px', borderRadius: '20px' }}>
                                ● {lang === 'ar' ? 'نشط' : 'Active'}
                              </span>}
                            </div>
                            <p style={{ fontSize: '13px', color: C.silver, marginBottom: isAllowed ? '12px' : '0', lineHeight: 1.6 }}>{desc}</p>
                            {isAllowed && (
                              <>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                                  <span style={{ fontSize: '11px', color: C.w40 }}>{lang === 'ar' ? 'التقدم' : 'Progress'}</span>
                                  <span style={{ fontSize: '11px', fontWeight: '800', color: C.gold }}>{pct}%</span>
                                </div>
                                <div style={{ background: C.lk30, borderRadius: '10px', height: '7px', overflow: 'hidden', marginBottom: '12px' }}>
                                  <div style={{ height: '100%', borderRadius: '10px', width: `${pct}%`, background: `linear-gradient(90deg, ${C.goldD}, ${C.gold})`, transition: 'width 0.8s ease' }} />
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                                  <span style={{ fontSize: '13px', color: C.gold, fontWeight: '800' }}>{lang === 'ar' ? 'ادخل الدورة ←' : 'Enter Course →'}</span>
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}

                {/* WhatsApp section */}
                <div style={{ marginTop: '28px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                    <div style={{ flex: 1, height: '1px', background: 'rgba(240,234,245,0.07)' }} />
                    <span style={{ fontSize: '11px', color: C.w40, whiteSpace: 'nowrap' }}>{lang === 'ar' ? 'التواصل المباشر' : 'Direct Contact'}</span>
                    <div style={{ flex: 1, height: '1px', background: 'rgba(240,234,245,0.07)' }} />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    {[
                      ['💬', t(lang, 'contactCoach'),   t(lang, 'whatsappHint'), 'https://wa.me/00962790360675'],
                      ['🎯', t(lang, 'contactAdvisor'), t(lang, 'whatsappHint'), 'https://wa.me/00962792112207'],
                    ].map(([icon, title, sub, href], i) => (
                      <a key={i} href={href} target="_blank" rel="noreferrer" style={{
                        display: 'flex', alignItems: 'center', gap: '12px', padding: '14px',
                        background: C.surface, border: `1px solid ${C.g15}`,
                        borderRadius: '14px', textDecoration: 'none', transition: 'all 0.2s',
                      }}>
                        <span style={{ fontSize: '22px', flexShrink: 0 }}>{icon}</span>
                        <div>
                          <div style={{ fontSize: '12px', fontWeight: '700', color: C.white, marginBottom: '3px' }}>{title}</div>
                          <div style={{ fontSize: '10px', color: C.w40 }}>{sub}</div>
                        </div>
                      </a>
                    ))}
                  </div>

                  {/* Social Media */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '12px' }}>
                    <a href="https://www.instagram.com/basharalasali/" target="_blank" rel="noreferrer" style={{
                      display: 'flex', alignItems: 'center', gap: '12px', padding: '14px',
                      background: 'linear-gradient(135deg, rgba(131,58,180,0.15), rgba(253,29,29,0.15), rgba(252,176,69,0.15))',
                      border: '1px solid rgba(253,29,29,0.25)',
                      borderRadius: '14px', textDecoration: 'none', transition: 'all 0.2s',
                    }}>
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
                        <defs>
                          <linearGradient id="ig" x1="0%" y1="100%" x2="100%" y2="0%">
                            <stop offset="0%" stopColor="#f09433"/>
                            <stop offset="25%" stopColor="#e6683c"/>
                            <stop offset="50%" stopColor="#dc2743"/>
                            <stop offset="75%" stopColor="#cc2366"/>
                            <stop offset="100%" stopColor="#bc1888"/>
                          </linearGradient>
                        </defs>
                        <rect x="2" y="2" width="20" height="20" rx="5" fill="url(#ig)"/>
                        <circle cx="12" cy="12" r="4.5" stroke="white" strokeWidth="1.8" fill="none"/>
                        <circle cx="17.5" cy="6.5" r="1.2" fill="white"/>
                      </svg>
                      <div>
                        <div style={{ fontSize: '12px', fontWeight: '700', color: C.white, marginBottom: '3px' }}>
                          {lang === 'ar' ? 'إنستجرام' : 'Instagram'}
                        </div>
                        <div style={{ fontSize: '10px', color: C.w40 }}>@basharalasali</div>
                      </div>
                    </a>

                    <a href="https://www.youtube.com/@coachbasharalasali" target="_blank" rel="noreferrer" style={{
                      display: 'flex', alignItems: 'center', gap: '12px', padding: '14px',
                      background: 'rgba(255,0,0,0.08)',
                      border: '1px solid rgba(255,0,0,0.2)',
                      borderRadius: '14px', textDecoration: 'none', transition: 'all 0.2s',
                    }}>
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="#FF0000" style={{ flexShrink: 0 }}>
                        <path d="M21.8 8s-.2-1.4-.8-2c-.8-.8-1.6-.8-2-.9C16.6 5 12 5 12 5s-4.6 0-7 .1c-.4.1-1.2.1-2 .9-.6.6-.8 2-.8 2S2 9.6 2 11.2v1.5c0 1.6.2 3.2.2 3.2s.2 1.4.8 2c.8.8 1.8.8 2.3.9C6.8 19 12 19 12 19s4.6 0 7-.2c.4-.1 1.2-.1 2-.9.6-.6.8-2 .8-2s.2-1.6.2-3.2v-1.5C22 9.6 21.8 8 21.8 8zM9.7 14.5V9.4l5.5 2.6-5.5 2.5z"/>
                      </svg>
                      <div>
                        <div style={{ fontSize: '12px', fontWeight: '700', color: C.white, marginBottom: '3px' }}>
                          {lang === 'ar' ? 'يوتيوب' : 'YouTube'}
                        </div>
                        <div style={{ fontSize: '10px', color: C.w40 }}>@coachbasharalasali</div>
                      </div>
                    </a>
                  </div>
                </div>
              </div>
            )}

            {/* ── LESSONS VIEW ── */}
            {view === 'lessons' && courseData && (
              <div style={{ maxWidth: '640px', margin: '0 auto' }} className="fade-in">
                <button onClick={() => { setView('courses'); setSelectedCourse(null) }} style={BTN.back}>
                  {t(lang, 'backToCourses')}
                </button>
                <div style={{ background: C.surface, border: `1px solid ${C.g15}`, borderRadius: '18px', padding: '20px', marginBottom: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '14px' }}>
                    <span style={{ fontSize: '28px' }}>{courseData.icon}</span>
                    <div>
                      <h2 style={{ fontSize: '16px', fontWeight: '800', color: C.white }}>{lang === 'ar' ? courseData.nameAr : courseData.nameEn}</h2>
                      <p style={{ fontSize: '12px', color: C.silver }}>{user.name}</p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <span style={{ fontSize: '12px', color: C.w40 }}>{t(lang, 'yourProgress')}</span>
                    <span style={{ fontSize: '13px', fontWeight: '800', color: C.gold }}>{coursePct}%</span>
                  </div>
                  <div style={{ background: C.lk30, borderRadius: '10px', height: '7px', overflow: 'hidden', marginBottom: '10px' }}>
                    <div style={{ height: '100%', width: `${coursePct}%`, background: `linear-gradient(90deg, ${C.goldD}, ${C.gold})`, borderRadius: '10px', transition: 'width 0.9s' }} />
                  </div>
                  <div style={{ display: 'flex', gap: '16px' }}>
                    <span style={{ fontSize: '12px', color: C.w40 }}>✅ {courseDone} {t(lang, 'completedCount')}</span>
                    <span style={{ fontSize: '12px', color: C.w40 }}>📚 {courseTotal - courseDone} {t(lang, 'remainingCount')}</span>
                  </div>
                </div>

                {/* Lesson search */}
                <div style={{ margin: '20px 0 12px', position: 'relative' }}>
                  <input
                    type="text"
                    value={lessonSearch}
                    onChange={e => setLessonSearch(e.target.value)}
                    placeholder={lang === 'ar' ? '🔍 ابحث في الدروس...' : '🔍 Search lessons...'}
                    style={{ width: '100%', background: C.surface, border: `1px solid ${C.lk30}`, borderRadius: '12px', padding: '10px 16px', color: C.white, fontSize: '13px', outline: 'none', boxSizing: 'border-box' }}
                  />
                </div>

                {courseLessons.map((lesson, i) => ({ lesson, i })).filter(({ lesson }) => {
                  if (!lessonSearch) return true
                  const q = lessonSearch.toLowerCase()
                  return (lesson.title||'').toLowerCase().includes(q) || (lesson.titleEn||'').toLowerCase().includes(q)
                }).map(({ lesson, i }) => {
                  const completed  = user.progress[lesson.id]
                  const accessible = canAccess(lesson, i)
                  const title    = lang === 'ar' ? (lesson.title || lesson.titleEn) : (lesson.titleEn || lesson.title)
                  const duration = lang === 'ar' ? (lesson.duration || lesson.durationEn) : (lesson.durationEn || lesson.duration)
                  return (
                    <div key={lesson.id} onClick={() => openLesson(lesson, i)} style={{
                      borderRadius: '14px', padding: '14px 16px', marginBottom: '10px',
                      display: 'flex', alignItems: 'center', gap: '14px',
                      cursor: accessible ? 'pointer' : 'default',
                      opacity: accessible ? 1 : 0.35,
                      background: completed ? 'rgba(74,222,128,0.08)' : accessible ? C.surface : 'rgba(10,15,10,0.5)',
                      border: `1px solid ${completed ? C.g30 : accessible ? C.g15 : 'rgba(255,255,255,0.04)'}`,
                      transition: 'all 0.2s',
                    }}>
                      <div style={{
                        width: '44px', height: '44px', borderRadius: '12px', flexShrink: 0,
                        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px',
                        background: completed ? C.g15 : accessible ? 'rgba(30,58,95,0.6)' : 'rgba(14,10,20,0.6)',
                        border: `1px solid ${completed ? C.g30 : accessible ? C.g15 : 'rgba(255,255,255,0.05)'}`,
                      }}>
                        {completed ? '✅' : accessible ? '▶️' : '🔒'}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: '700', fontSize: '14px', marginBottom: '5px', color: completed ? C.gold : accessible ? C.white : C.silver }}>
                          {i + 1}. {title}
                        </div>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '11px', color: C.w40 }}>⏱ {duration}</span>
                          {lesson.free && <span style={{ fontSize: '10px', background: 'rgba(74,222,128,0.1)', color: C.gold, padding: '2px 8px', borderRadius: '6px', border: `1px solid ${C.g20}` }}>{t(lang, 'free')}</span>}
                          {user.quizScores[lesson.id] != null && <span style={{ fontSize: '10px', background: 'rgba(183,148,244,0.1)', color: C.purple, padding: '2px 8px', borderRadius: '6px' }}>📝 {user.quizScores[lesson.id]}%</span>}
                          {!accessible && <span style={{ fontSize: '10px', color: C.w40, fontStyle: 'italic' }}>{lang === 'ar' ? 'أكمل الدرس السابق أولاً' : 'Complete previous first'}</span>}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {/* ── LESSON VIEW ── */}
            {view === 'lesson' && activeLesson && (
              <div style={{ maxWidth: '780px', margin: '0 auto' }} className="fade-in">
                <button onClick={() => setView('lessons')} style={{ ...BTN.back, marginBottom: '16px' }}>{t(lang, 'backBtn')}</button>
                <div
                  style={{ position: 'relative', background: '#000', aspectRatio: '16/9', borderRadius: '16px', overflow: 'hidden', border: `1px solid ${C.g15}` }}
                  onContextMenu={e => e.preventDefault()}
                >
                  {videoLoading && (
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.w40, fontSize: '14px', gap: '10px' }}>
                      <div style={VID.spinner} />{t(lang, 'loadingVideo')}
                    </div>
                  )}
                  {videoError && !videoLoading && (
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#F0807A', fontSize: '14px', gap: '12px', padding: '24px', textAlign: 'center' }}>
                      <span style={{ fontSize: '36px' }}>⚠️</span>
                      <span style={{ fontWeight: '700' }}>{videoError}</span>
                      <button onClick={() => openLesson(activeLesson)} style={{ marginTop: '8px', padding: '8px 20px', borderRadius: '8px', border: '1px solid #F0807A', background: 'transparent', color: '#F0807A', cursor: 'pointer', fontSize: '13px' }}>
                        {lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}
                      </button>
                    </div>
                  )}
                  {videoUrl && (
                    <>
                      {/* ── Video player ── */}
                      <video
                        ref={videoRef}
                        src={videoUrl}
                        controls
                        preload="metadata"
                        controlsList="nodownload noremoteplayback"
                        disablePictureInPicture
                        disableRemotePlayback
                        onContextMenu={e => e.preventDefault()}
                        onKeyDown={e => { if((e.ctrlKey||e.metaKey) && ['s','S','u','U'].includes(e.key)) e.preventDefault() }}
                        onError={() => setVideoError('تعذّر تشغيل الفيديو — حاول مرة أخرى')}
                        style={{ width: '100%', height: '100%', display: 'block' }}
                      />

                      {/* ── Transparent overlay (blocks right-click save on video element) ── */}
                      <div style={{ position:'absolute', inset:0, zIndex:1, pointerEvents:'none' }} />

                      {/* ── Watermark grid ── */}
                      <div style={{ position:'absolute', inset:0, zIndex:2, pointerEvents:'none', overflow:'hidden', userSelect:'none' }}>
                        {/* Diagonal repeating watermark */}
                        {[
                          { top:'15%',  left:'5%',  rotate:'-25deg' },
                          { top:'15%',  left:'55%', rotate:'-25deg' },
                          { top:'42%',  left:'28%', rotate:'-25deg' },
                          { top:'65%',  left:'5%',  rotate:'-25deg' },
                          { top:'65%',  left:'55%', rotate:'-25deg' },
                          { top:'85%',  left:'30%', rotate:'-25deg' },
                        ].map((pos, i) => (
                          <div key={i} style={{
                            position:'absolute',
                            top: pos.top, left: pos.left,
                            transform: `rotate(${pos.rotate})`,
                            fontSize: '13px',
                            fontWeight: '700',
                            fontFamily: 'monospace',
                            color: 'rgba(255,255,255,0.13)',
                            whiteSpace: 'nowrap',
                            letterSpacing: '0.08em',
                            textShadow: '0 1px 2px rgba(0,0,0,0.5)',
                          }}>
                            {user.username} · بشار أكاديمي
                          </div>
                        ))}
                        {/* Fixed corner watermark */}
                        <div style={{
                          position:'absolute', bottom:'52px', right:'10px',
                          fontSize:'11px', fontFamily:'monospace', fontWeight:'700',
                          color:'rgba(255,255,255,0.18)', letterSpacing:'0.06em',
                          textShadow:'0 1px 3px rgba(0,0,0,0.7)',
                        }}>
                          {user.username}
                        </div>
                      </div>
                    </>
                  )}
                </div>
                {/* ── Video speed control ── */}
                {videoUrl && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 4px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '12px', color: C.silver, fontWeight: '600' }}>{lang === 'ar' ? 'سرعة الفيديو:' : 'Speed:'}</span>
                    {[0.75, 1, 1.25, 1.5, 2].map(s => (
                      <button key={s} onClick={() => { setVideoSpeed(s); if (videoRef.current) videoRef.current.playbackRate = s }} style={{ padding: '4px 12px', borderRadius: '8px', border: `1px solid ${videoSpeed === s ? C.gold : C.lk30}`, background: videoSpeed === s ? C.g15 : 'transparent', color: videoSpeed === s ? C.gold : C.silver, fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}>
                        {s}×
                      </button>
                    ))}
                  </div>
                )}

                <div style={{ padding: '20px 0' }}>
                  <h2 style={{ fontSize: '19px', fontWeight: '800', marginBottom: '10px', color: C.white }}>
                    {lang === 'ar' ? (activeLesson.title || activeLesson.titleEn) : (activeLesson.titleEn || activeLesson.title)}
                  </h2>
                  <p style={{ color: C.w40, fontSize: '14px', lineHeight: 1.7, marginBottom: '20px' }}>
                    {lang === 'ar' ? (activeLesson.desc || activeLesson.descEn) : (activeLesson.descEn || activeLesson.desc)}
                  </p>
                  {!user.progress[activeLesson.id]
                    ? <button onClick={markComplete} style={BTN.complete}>{t(lang, 'finishLesson')}</button>
                    : <div style={BTN.doneLabel}>{t(lang, 'lessonAlreadyDone')}</div>
                  }
                  <LessonNotes lessonId={activeLesson.id} lang={lang} />
                </div>
              </div>
            )}

            {/* ── QUIZ VIEW ── */}
            {view === 'quiz' && quiz && (
              <div style={{ maxWidth: '600px', margin: '0 auto' }} className="fade-in">
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '20px', alignItems: 'center' }}>
                  <span style={{ color: C.gold, fontWeight: '700', fontSize: '15px' }}>{t(lang, 'quizTitle')}</span>
                  <span style={{ color: C.w40, fontSize: '13px' }}>{t(lang, 'question')} {quizStep + 1} {t(lang, 'of')} {quiz.questions.length}</span>
                </div>
                <div style={{ background: C.lk30, borderRadius: '10px', height: '6px', overflow: 'hidden', marginBottom: '28px' }}>
                  <div style={{ height: '100%', background: `linear-gradient(90deg, ${C.goldD}, ${C.gold})`, width: `${(quizStep / quiz.questions.length) * 100}%`, transition: 'width 0.4s' }} />
                </div>
                <h3 style={{ fontSize: '18px', fontWeight: '700', marginBottom: '20px', lineHeight: 1.7, color: C.white }}>
                  {lang === 'ar' ? quiz.questions[quizStep].q : (quiz.questions[quizStep].qEn || quiz.questions[quizStep].q)}
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {(lang === 'ar' ? quiz.questions[quizStep].opts : (quiz.questions[quizStep].optsEn || quiz.questions[quizStep].opts))
                    .map((opt, i) => (
                      <button key={i} onClick={() => submitAnswer(i)} style={{
                        width: '100%', padding: '14px 18px', textAlign: 'inherit',
                        background: C.surface, border: `1px solid ${C.g15}`,
                        borderRadius: '12px', color: C.white, fontSize: '14px', cursor: 'pointer', transition: 'all 0.2s', lineHeight: 1.5,
                      }}>{opt}</button>
                    ))}
                </div>
              </div>
            )}

            {/* ── QUIZ RESULT ── */}
            {view === 'quizResult' && quizResult && (
              <div style={{ maxWidth: '560px', margin: '0 auto' }} className="bounce-in">
                {/* Score header */}
                <div style={{ textAlign: 'center', marginBottom: '28px' }}>
                  <div style={{ fontSize: '56px', marginBottom: '8px' }}>
                    {quizResult.score >= 80 ? '🏆' : quizResult.score >= 60 ? '👍' : '💪'}
                  </div>
                  <div style={{ fontSize: '48px', fontWeight: '900', marginBottom: '6px', color: quizResult.score >= 80 ? C.gold : quizResult.score >= 60 ? C.goldL : C.red }}>
                    {quizResult.score}%
                  </div>
                  <p style={{ fontSize: '15px', fontWeight: '700', color: C.white, marginBottom: '4px' }}>
                    {quizResult.score >= 80 ? t(lang, 'excellent') : quizResult.score >= 60 ? t(lang, 'good') : t(lang, 'retry')}
                  </p>
                  <p style={{ color: C.w40, fontSize: '13px' }}>{quizResult.correct} {t(lang, 'correctFrom')} {quizResult.total}</p>
                </div>

                {/* Answer review */}
                {quizResult.results && (
                  <div style={{ marginBottom: '24px' }}>
                    <h4 style={{ fontSize: '13px', color: C.silver, fontWeight: '700', marginBottom: '14px', borderBottom: `1px solid ${C.lk30}`, paddingBottom: '8px' }}>
                      {lang === 'ar' ? '📋 مراجعة الإجابات' : '📋 Answer Review'}
                    </h4>
                    {quizResult.results.map((r, i) => (
                      <div key={i} style={{ background: r.isCorrect ? 'rgba(46,204,113,0.06)' : 'rgba(252,129,129,0.06)', border: `1px solid ${r.isCorrect ? 'rgba(46,204,113,0.2)' : 'rgba(252,129,129,0.2)'}`, borderRadius: '14px', padding: '14px 16px', marginBottom: '10px' }}>
                        <p style={{ fontSize: '13px', fontWeight: '700', color: C.white, marginBottom: '10px', lineHeight: 1.5 }}>
                          {i + 1}. {r.question}
                        </p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                            <span style={{ fontSize: '14px', flexShrink: 0 }}>{r.isCorrect ? '✅' : '❌'}</span>
                            <span style={{ fontSize: '12px', color: r.isCorrect ? C.emerald : C.red }}>
                              {lang === 'ar' ? 'إجابتك: ' : 'Your answer: '}<strong>{r.yourAnswer}</strong>
                            </span>
                          </div>
                          {!r.isCorrect && (
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                              <span style={{ fontSize: '14px', flexShrink: 0 }}>✔️</span>
                              <span style={{ fontSize: '12px', color: C.emerald }}>
                                {lang === 'ar' ? 'الإجابة الصحيحة: ' : 'Correct answer: '}<strong>{r.correctAnswer}</strong>
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <button onClick={() => setView('lessons')} style={BTN.complete}>{t(lang, 'backToLessons')}</button>
              </div>
            )}

            {/* ── COMMUNITY VIEW ── */}
            {view === 'community' && (
              <CommunityView user={user} lang={lang} />
            )}

            {/* ── PROFILE VIEW ── */}
            {view === 'profile' && (
              <ProfileView user={user} lang={lang} COURSES_DATA={COURSES_DATA} onUserUpdate={handleUserUpdate} />
            )}

          </div>
        </div>
      </div>
    </>
    </PaletteCtx.Provider>
  )
}

// ─── getServerSideProps (unchanged) ───────────────────────────────────────
export async function getServerSideProps({ req }) {
  const { parse } = await import('cookie')
  const { verifyToken } = await import('../lib/auth')
  const { getUser } = await import('../lib/users-store')
  const cookies = parse(req.headers.cookie || '')
  const token = cookies['ba_session']
  if (!token) return { redirect: { destination: '/', permanent: false } }
  const session = verifyToken(token)
  if (!session) return { redirect: { destination: '/', permanent: false } }
  const user = await getUser(session.username)
  if (!user || user.role !== 'student') {
    if (user?.role === 'admin') return { redirect: { destination: '/admin', permanent: false } }
    return { redirect: { destination: '/', permanent: false } }
  }
  return {
    props: {
      initialUser: {
        username: session.username, name: user.name, avatar: user.avatar,
        role: user.role, progress: user.progress || {}, quizScores: user.quizScores || {},
        allowedCourse: user.allowedCourse || 'starter',
        phone:  user.phone  || '',
        gender: user.gender || '',
        photo:  user.photo  || '',
        subscriptionType:   user.subscriptionType   || 'permanent',
        subscriptionExpiry: user.subscriptionExpiry || null,
        lastActiveAt: user.lastActiveAt || null,
      }
    }
  }
}

// ─── Style Builder Functions ───────────────────────────────────────────────
const buildBTN = C => ({
  back: {
    display: 'inline-flex', alignItems: 'center',
    background: 'none', border: `1px solid ${C.g20}`,
    borderRadius: '10px', color: C.silver, padding: '7px 16px',
    cursor: 'pointer', fontSize: '13px', marginBottom: '16px', fontWeight: '600',
  },
  complete: {
    width: '100%', padding: '14px',
    background: `linear-gradient(135deg, ${C.gold}, ${C.goldD})`,
    border: 'none', borderRadius: '14px',
    color: C.navy, fontSize: '15px', fontWeight: '900', cursor: 'pointer',
    boxShadow: '0 4px 24px rgba(74,222,128,0.3)', transition: 'transform 0.15s',
  },
  doneLabel: {
    textAlign: 'center', padding: '13px',
    background: C.g10, border: `1px solid ${C.g20}`,
    borderRadius: '14px', color: C.gold, fontSize: '14px', fontWeight: '700',
  }
})

const buildVID = C => ({
  spinner: {
    width: '20px', height: '20px', borderRadius: '50%',
    border: `2px solid ${C.g20}`, borderTopColor: C.gold,
    animation: 'spin 0.8s linear infinite',
  },
  watermark: {
    position: 'absolute', bottom: '50px', left: '14px',
    fontSize: '11px', color: 'rgba(255,255,255,0.15)',
    pointerEvents: 'none', userSelect: 'none', zIndex: 2, fontFamily: 'monospace',
  }
})

const buildOVL = C => ({
  overlay: {
    position: 'fixed', inset: 0, zIndex: 9999,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: 'rgba(10,15,10,0.88)', backdropFilter: 'blur(8px)', padding: '1.5rem',
  },
  modal: {
    background: C.surface, border: `1px solid ${C.g30}`,
    borderRadius: '24px', padding: '2.5rem 2rem', maxWidth: '400px', width: '100%', textAlign: 'center',
    boxShadow: '0 0 60px rgba(74,222,128,0.15)',
  },
  celebIcon: { fontSize: '64px', marginBottom: '1rem', display: 'block' },
  celebTitle: { fontSize: '26px', fontWeight: '900', color: C.gold, marginBottom: '8px' },
  celebMsg: { fontSize: '15px', color: C.w50 },
  primaryBtn: {
    width: '100%', padding: '13px',
    background: `linear-gradient(135deg, ${C.gold}, ${C.goldD})`,
    border: 'none', borderRadius: '12px', color: C.navy,
    fontSize: '15px', fontWeight: '900', cursor: 'pointer',
    boxShadow: '0 4px 20px rgba(74,222,128,0.3)',
  },
  secondaryBtn: {
    width: '100%', padding: '12px',
    background: 'transparent', border: `1px solid ${C.g20}`,
    borderRadius: '12px', color: C.w50, fontSize: '14px', fontWeight: '600', cursor: 'pointer',
  }
})

const buildCERT = C => ({
  overlay: { position: 'fixed', inset: 0, zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', overflowY: 'auto' },
  backdrop: { position: 'fixed', inset: 0, background: 'rgba(10,15,10,0.95)', backdropFilter: 'blur(8px)', zIndex: -1 },
  wrapper: { display: 'flex', flexDirection: 'column', gap: '16px', alignItems: 'center', width: '100%', maxWidth: '600px' },
  paper: { width: '100%', background: '#0a0614', borderRadius: '4px', boxShadow: `0 0 60px rgba(74,222,128,0.2)` },
  outerBorder: { border: `3px solid ${C.gold}`, borderRadius: '4px', padding: '6px' },
  innerBorder: { border: `1px solid ${C.g30}`, borderRadius: '2px', padding: '2.5rem 2rem', textAlign: 'center' },
  topDeco: { display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' },
  decoLine: { flex: 1, height: '1px', background: `linear-gradient(90deg,transparent,${C.g30},transparent)` },
  decoStar: { color: C.gold, fontSize: '14px' },
  platformName: { fontSize: '20px', fontWeight: '700', color: C.gold, fontFamily: "'El Messiri',serif", letterSpacing: '2px', marginBottom: '6px' },
  platformSub: { fontSize: '11px', color: C.w40, marginBottom: '16px' },
  divider: { width: '80px', height: '2px', margin: '14px auto', background: `linear-gradient(90deg,transparent,${C.gold},transparent)` },
  dividerThin: { width: '40px', height: '1px', margin: '10px auto', background: C.g30 },
  certLabel: { fontSize: '22px', fontWeight: '900', color: C.white, letterSpacing: '1px' },
  bodyText: { color: C.w50, lineHeight: 1.8 },
  studentName: { fontSize: '26px', fontWeight: '900', color: C.gold, margin: '10px 0' },
  courseName: { fontSize: '16px', fontWeight: '700', color: C.white, margin: '6px 0 14px' },
  hoursBox: { display: 'inline-block', padding: '8px 24px', border: `1px solid rgba(74,222,128,0.35)`, borderRadius: '30px', background: 'rgba(74,222,128,0.06)', margin: '8px auto' },
  hoursText: { fontSize: '13px', color: C.gold, fontWeight: '700' },
  footer: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '16px' },
  footerItem: { textAlign: 'center', flex: 1 },
  footerLabel: { fontSize: '10px', color: C.w40, marginBottom: '4px' },
  footerValue: { fontSize: '12px', fontWeight: '700', color: C.w50 },
  footerSeal: { flex: 1, display: 'flex', justifyContent: 'center' },
  sealCircle: { width: '56px', height: '56px', borderRadius: '50%', border: `2px solid ${C.g30}`, background: C.g10, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  actions: { display: 'flex', gap: '12px', width: '100%' },
  printBtn: { flex: 1, padding: '12px', background: `linear-gradient(135deg,${C.gold},${C.goldD})`, border: 'none', borderRadius: '12px', color: C.navy, fontSize: '14px', fontWeight: '900', cursor: 'pointer' },
  closeBtn: { flex: 1, padding: '12px', background: C.surface, border: `1px solid ${C.g20}`, borderRadius: '12px', color: C.w50, fontSize: '14px', fontWeight: '600', cursor: 'pointer' },
})
