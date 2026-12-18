import { playSound } from '../audio/player'
import { forwardRef, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, animate, LayoutGroup, motion, useDragControls, useIsPresent, useReducedMotion } from 'motion/react'
import { AccountBadge, Chevron, Disclosure, DrawerButton, FieldError, TabContent, TooltipButton } from './beui-motion'
import { contentIn, contentOut, easeOut, layoutSpring, pressSpring, slideIn, slideOut } from '../motion/tokens'
import { teamSchema } from '../../shared/team-schema.mjs'
import { nonBreakingText } from '../../shared/typography.mjs'
import { isInfoOnlyTeam } from '../../shared/team-map.mjs'
import { ticketGroupById } from './ticket-groups'
import type { Team, TeamNode, TeamRecord, ContactFields, ContactPerson } from '../../shared/team-types.js'
import { ApiError, createBlankAchievement, createBlankTeamNode, getTeam, patchTeam } from './api'
import './team-drawer.css'

type DrawerTab = 'about' | 'goals'
type ConfirmAction = 'close' | 'cancel-edit' | 'reload-latest' | null
type FieldErrors = Record<string, string>

const drawerAsset = '/assets/team-drawer/'
const drawerOffscreen = '100%'
const sheetQuery = '(max-width: 600px), (max-width: 900px) and (max-height: 500px) and (pointer: coarse)'

function drawerTransform({ x }: { x?: string | number }, transform: string) {
  // On desktop the panel also has a gap between its right edge and the viewport.
  if (typeof x !== 'string' || !x.endsWith('%')) return transform
  const travel = parseFloat(x) / 100
  return `translateX(calc(${x} + ${travel} * var(--viewport-gap)))`
}
const inputPaths: Array<{ key: 'leaderName' | 'role' | 'user' | keyof ContactFields; label: string }> = [
  { key: 'leaderName', label: 'Имя руководителя' },
  { key: 'role', label: 'Роль' },
  { key: 'user', label: 'Контакт (ранее сохранённый)' },
  { key: 'telegram', label: 'Telegram' },
  { key: 'time', label: 'TiMe' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Телефон' },
]

function cloneTeam(team: Team): Team {
  return structuredClone(team)
}

function hasChanges(draft: Team, baseline: Team) {
  return JSON.stringify(draft) !== JSON.stringify(baseline)
}

function findFocusable(root: HTMLElement) {
  return [...root.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')]
    .filter(element => !element.closest('[hidden], [inert], [aria-hidden="true"]'))
}

function TextInput({ label, value, onChange, error, type = 'text', autoCapitalize, name }: {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  type?: string
  autoCapitalize?: string
  name?: string
}) {
  const field = useRef<HTMLInputElement>(null)
  const errorId = useId()
  const reduce = useReducedMotion()
  const hasError = Boolean(error)
  useEffect(() => {
    if (!hasError || reduce || !field.current) return
    const controls = animate(field.current, { x: [0, -4, 3, -2, 1, 0] }, { duration: 0.32, ease: easeOut })
    return () => controls.cancel()
  }, [hasError, reduce])
  return (
    <label className={`td-input${error ? ' is-error' : ''}`}>
      <span className="td-input-label">{nonBreakingText(label)}</span>
      <input
        ref={field}
        aria-describedby={error ? errorId : undefined}
        type={type}
        name={name}
        value={value}
        placeholder=" "
        onChange={event => onChange(event.target.value)}
        autoCapitalize={autoCapitalize}
        spellCheck={false}
        aria-invalid={Boolean(error)}
      />
      <FieldError id={errorId} message={error} />
    </label>
  )
}

function TextArea({ label, value, onChange, error, size = 'regular' }: {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  size?: 'regular' | 'large'
}) {
  const errorId = useId()
  const field = useRef<HTMLTextAreaElement>(null)
  const caption = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const area = field.current!
    const title = caption.current!
    let width = -1
    let labelHeight = -1
    const fit = () => {
      if (width === area.clientWidth && labelHeight === title.offsetHeight) return
      width = area.clientWidth
      labelHeight = title.offsetHeight
      area.style.paddingTop = `${labelHeight + 9}px`
      area.style.height = 'auto'
      area.style.height = `${area.scrollHeight + area.offsetHeight - area.clientHeight}px`
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(area)
    observer.observe(title)
    const fontsChanged = () => { width = -1; fit() }
    document.fonts.addEventListener('loadingdone', fontsChanged)
    return () => {
      observer.disconnect()
      document.fonts.removeEventListener('loadingdone', fontsChanged)
    }
  }, [value])
  return (
    <label className={`td-textarea${size === 'large' ? ' is-large' : ''}${error ? ' is-error' : ''}`}>
      <span ref={caption} className="td-textarea-label">{nonBreakingText(label)}</span>
      <textarea ref={field} value={value} placeholder=" " onChange={event => onChange(event.target.value)} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} />
      <FieldError id={errorId} message={error} />
    </label>
  )
}

function Ticket({ team }: { team: Team }) {
  const personal = isInfoOnlyTeam(team.id)
  const category = personal ? undefined : ticketGroupById.get(team.id) ?? team.category
  return (
    <div className="td-ticket">
      <div className="td-ticket-art" aria-hidden="true">
        <img className="td-ticket-shape" src={`${drawerAsset}ticket.svg`} alt="" />
        <span className="td-ticket-divider" />
      </div>
      <img className="td-sparkle td-sparkle-large" src={`${drawerAsset}sparkle-large.svg`} alt="" />
      <img className="td-sparkle td-sparkle-small" src={`${drawerAsset}sparkle-small.svg`} alt="" />
      <div className="td-ticket-title">
        {category && <span>{nonBreakingText(category)}</span>}
        <strong id="team-drawer-team-name">{nonBreakingText(personal ? team.leaderName || team.name : team.name)}</strong>
        {personal && team.role && <span>{nonBreakingText(team.role)}</span>}
      </div>
    </div>
  )
}

function TabBar({ active, onChange, personal = false }: { active: DrawerTab; onChange: (tab: DrawerTab) => void; personal?: boolean }) {
  const reduce = useReducedMotion()
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const tabs: Array<{ id: DrawerTab; label: string }> = [
    { id: 'about', label: personal ? 'Обо мне' : 'О команде' },
    { id: 'goals', label: 'Итоги года' },
  ]
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = tabs.findIndex(tab => tab.id === active)
    let next = index
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length
    else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = tabs.length - 1
    else return
    event.preventDefault()
    onChange(tabs[next].id)
    refs.current[next]?.focus()
  }
  return (
    <div className="td-tabs" role="tablist" aria-label={personal ? "Информация о руководителе" : "Информация о команде"} onKeyDown={onKeyDown}>
      <motion.span className="td-tab-indicator" aria-hidden="true" initial={false}
        animate={{ x: active === 'about' ? 'calc(0% + 0px)' : 'calc(100% + 4px)' }}
        transition={reduce ? { duration: 0 } : layoutSpring} />
      {tabs.map(({ id, label }, index) => (
        <motion.button
          key={id}
          ref={node => { refs.current[index] = node }}
          className={`td-tab${active === id ? ' is-active' : ''}${id === 'goals' ? ' has-sparkle' : ''}`}
          type="button"
          role="tab"
          id={`team-drawer-tab-${id}`}
          aria-controls={`team-drawer-panel-${id}`}
          aria-selected={active === id}
          tabIndex={active === id ? 0 : -1}
          onClick={() => onChange(id)}
          initial={false}
          animate="rest"
          whileTap={reduce ? undefined : 'pressed'}
        >
          <motion.span className="td-tab-content"
            variants={{ rest: { scale: 1 }, pressed: { scale: 0.97 } }} transition={pressSpring}>
            {id === 'goals' && <span className="td-tab-sparkles" aria-hidden="true"><img src={`${drawerAsset}sparkle-large.svg`} alt="" /><img src={`${drawerAsset}sparkle-small.svg`} alt="" /></span>}
            {nonBreakingText(label)}
          </motion.span>
        </motion.button>
      ))}
    </div>
  )
}

const contactKeys = ['telegram', 'time', 'email', 'phone'] as const
const contactLabels = { telegram: 'Telegram', time: 'TiMe', email: 'Email', phone: 'Телефон' }
function ContactIcon({ kind }: { kind: keyof ContactFields | 'space' }) {
  const paths = { telegram: 'M3 11 21 3l-4 18-6-6-4 3 1-6 10-7', time: 'M3 4h13v10H8l-5 4z M17 8h4v11h-5l-3 3v-5', email: 'M3 5h18v14H3z M3 6l9 7 9-7', phone: 'M7 3H4c-3 9 8 20 17 17v-3l-5-3-3 3-6-6 3-3z', space: 'M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M1 21v-3a7 7 0 0 1 14 0v3 M16 4a4 4 0 0 1 0 8 M17 14a6 6 0 0 1 6 6' }
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[kind]} /></svg>
}
function ContactBadge({ kind, value }: { kind: keyof ContactFields; value: string }) {
  const [copied, setCopied] = useState(false)
  const v = value.trim()
  const href = kind === 'telegram' && /^@?[a-zA-Z0-9_]+$/.test(v) ? 'https://t.me/' + v.replace(/^@/, '') : kind === 'telegram' && /^https:\/\/t\.me\/[a-zA-Z0-9_]+\/?$/.test(v) ? v : kind === 'email' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? 'mailto:' + v : kind === 'phone' && /^\+?[\d ()-]+$/.test(v) ? 'tel:' + v.replace(/[ ()-]/g, '') : undefined
  useEffect(() => { if (!copied) return; const timer = window.setTimeout(() => setCopied(false), 1800); return () => window.clearTimeout(timer) }, [copied])
  const content = <><ContactIcon kind={kind} />{copied ? 'Скопировано' : value}</>
  return href ? <a className="td-contact-badge" href={href} target={kind === 'telegram' ? '_blank' : undefined} rel="noreferrer" aria-label={contactLabels[kind] + ': ' + value}>{content}</a> : <button type="button" className="td-contact-badge" aria-label={contactLabels[kind] + ': ' + value} onClick={() => { void navigator.clipboard.writeText(value).then(() => setCopied(true)).catch(() => {}) }}>{content}</button>
}
function ContactBadges({ person }: { person: ContactFields }) {
  return <div className="td-contact-badges">{contactKeys.map(key => person[key]?.trim() ? <ContactBadge key={key} kind={key} value={person[key]!} /> : null)}</div>
}
function TeamSpace({ team }: { team: Team }) {
  const value = team.space || team.spaceUrl || ''
  const url = team.spaceUrl || team.space
  if (!value.trim()) return null
  return <section className="td-about-text"><h2>Пространство команды</h2>{/^https?:\/\//i.test(url.trim()) ? <a className="td-space-link" href={url.trim()} target="_blank" rel="noreferrer"><ContactIcon kind="space" /><span>{nonBreakingText(value)}</span></a> : <p>{nonBreakingText(value)}</p>}</section>
}
function ContactEditor({ person, collapsed, onToggle, onDelete, onChange }: { person: ContactPerson; collapsed: boolean; onToggle: () => void; onDelete: () => void; onChange: (person: ContactPerson) => void }) {
  return <article className="td-team-node td-team-node-level-2"><header className="td-node-heading"><strong>{person.name || 'Контакт'}</strong><div className="td-node-actions"><ActionIconButton label="Удалить контакт" src="trash.svg" onClick={onDelete} /><ActionIconButton label={collapsed ? 'Развернуть контакт' : 'Свернуть контакт'} src="chevron-down.svg" expanded={!collapsed} onClick={onToggle} /></div></header><Disclosure open={!collapsed}><div className="td-node-fields"><TextInput label="Имя" value={person.name} onChange={name => onChange({...person, name})} />{contactKeys.map(key => <TextInput key={key} label={contactLabels[key]} value={person[key] ?? ''} onChange={value => onChange({...person, [key]: value})} />)}</div></Disclosure></article>
}

function TeamLead({ team, compact = false }: { team: Pick<TeamNode, 'leaderName' | 'role' | 'user' | keyof ContactFields>; compact?: boolean }) {
  return (
    <div className={`td-team-lead${compact ? ' is-compact' : ''}`}>
      {team.leaderName && <strong>{nonBreakingText(team.leaderName)}</strong>}
      {team.role && <span className="td-team-role">{nonBreakingText(team.role)}</span>}
      {team.user && <AccountBadge user={team.user} />}
      <ContactBadges person={team} />
    </div>
  )
}

function AboutText({ title, value, href }: { title: string; value: string; href?: boolean }) {
  if (!value.trim()) return null
  const safeHref = href && /^https:\/\//i.test(value.trim())
  return (
    <section className="td-about-text">
      <h2>{nonBreakingText(title)}</h2>
      {safeHref
        ? <a href={value.trim()} target="_blank" rel="noreferrer">{nonBreakingText(value)}</a>
        : <div className="td-paragraphs">{value.split(/\r?\n+/).filter(Boolean).map((part, index) => <p key={index}>{nonBreakingText(part)}</p>)}</div>}
    </section>
  )
}

function NestedTeamView({ team, level }: { team: TeamNode; level: number }) {
  return (
    <div className="td-subteam-group">
      <article className={`td-subteam td-subteam-level-${level}`}>
        <span className="td-subteam-icon" aria-hidden="true"><ContactIcon kind="space" /></span>
        <h3>{nonBreakingText(team.name)}</h3>
        {team.description && <div className="td-paragraphs">{team.description.split(/\r?\n+/).filter(Boolean).map((part, index) => <p key={index}>{nonBreakingText(part)}</p>)}</div>}
        <TeamLead team={team} compact />
      </article>
      {level < 3 && team.children.length > 0 && (
        <div className="td-subteam-children">
          {team.children.map(child => <NestedTeamView key={child.id} team={child} level={level + 1} />)}
        </div>
      )}
    </div>
  )
}

function AboutView({ team }: { team: Team }) {
  const infoOnly = isInfoOnlyTeam(team.id)
  return (
    <div className="td-view-content" role="tabpanel" id="team-drawer-panel-about" aria-labelledby="team-drawer-tab-about">
      {!infoOnly && <div className="td-about-lead">
        <TeamLead team={team} />
      </div>}
      <AboutText title={infoOnly ? "За что отвечаю" : "Чем занимается команда"} value={team.about} />
      <AboutText title="С чем можно обращаться" value={team.requests} />
      <AboutText title={infoOnly ? "Моя суперсила" : "Суперсила"} value={team.superpower} />
      {!infoOnly && <TeamSpace team={team} />}
      {infoOnly && <><AboutText title="За пределами работы" value={team.outsideWork ?? ""} /><AboutText title="Что вдохновляет меня" value={team.inspiration ?? ""} /></>}
      {(team.contacts || team.contactPeople?.some(p => p.name || contactKeys.some(k => p[k]?.trim()))) && <section className="td-about-text td-contacts-section"><h2>Контакты для связи</h2>{team.contacts && <p>{nonBreakingText(team.contacts)}</p>}{team.contactPeople?.filter(p => p.name || contactKeys.some(k => p[k]?.trim())).map(p => <article className="td-subteam td-contact-person" key={p.id}>{p.name && <strong>{nonBreakingText(p.name)}</strong>}<ContactBadges person={p} /></article>)}</section>}
      {!infoOnly && team.children.length > 0 && (
        <section className="td-structure-section" aria-label="Структура команды">
          <h2>Команда</h2>
          <div className="td-subteams-view">
            {team.children.map(child => <NestedTeamView key={child.id} team={child} level={2} />)}
          </div>
        </section>
      )}
    </div>
  )
}

function GoalsView({ team }: { team: Team }) {
  return (
    <div className="td-view-content td-goals-view" role="tabpanel" id="team-drawer-panel-goals" aria-labelledby="team-drawer-tab-goals">
      {team.achievements.map(achievement => (
        <article className="td-achievement-view" key={achievement.id}>
          <h2>{nonBreakingText(achievement.title)}</h2>
          {achievement.description && <p>{nonBreakingText(achievement.description)}</p>}
        </article>
      ))}
      {isInfoOnlyTeam(team.id) && <><AboutText title="Чем горжусь в 2026 году" value={team.proudOf ?? ""} /><AboutText title="Чего жду от 2027 года" value={team.nextYear ?? ""} /></>}
      <AboutText title="Пожелание коллегам на 2027 год" value={team.wish2027 ?? ""} />
    </div>
  )
}

function updateTeamNode(nodes: TeamNode[], id: string, update: (node: TeamNode) => TeamNode): TeamNode[] {
  return nodes.map(node => node.id === id
    ? update(node)
    : { ...node, children: updateTeamNode(node.children, id, update) })
}

function toggleSetValue(set: Set<string>, id: string) {
  const next = new Set(set)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  return next
}

function LeaderEditor({
  value,
  path,
  onChange,
  errors,
}: {
  value: Pick<TeamNode, 'leaderName' | 'role' | 'user' | keyof ContactFields>
  path: string
  onChange: (key: 'leaderName' | 'role' | 'user' | keyof ContactFields, value: string) => void
  errors: FieldErrors
}) {
  return (
    <div className="td-leader-fields">
      {inputPaths.map(({ key, label }) => {
        const fieldPath = path ? `${path}.${key}` : key
        return (
          <div className="td-field-group" key={key}>
            <TextInput
              label={label}
              name={fieldPath}
              value={value[key] ?? ''}
              onChange={text => onChange(key, text)}
              error={errors[fieldPath]}
              autoCapitalize={key === 'user' ? 'none' : undefined}
            />
          </div>
        )
      })}
    </div>
  )
}

function EditField({
  label,
  value,
  onChange,
  path,
  errors,
  size,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  path: string
  errors: FieldErrors
  size?: 'regular' | 'large'
}) {
  return (
    <div className="td-field-group">
      <TextArea label={label} value={value} onChange={onChange} error={errors[path]} size={size} />
    </div>
  )
}

function ActionIconButton({ label, src, onClick, expanded }: {
  label: string
  src: string
  onClick: () => void
  expanded?: boolean
}) {
  return (
    <TooltipButton className="ui-icon-button td-icon-button" type="button" label={label} aria-expanded={expanded} onClick={onClick}>
      {expanded === undefined ? <img src={`${drawerAsset}${src}`} alt="" /> : <Chevron expanded={expanded} src={`${drawerAsset}${src}`} />}
    </TooltipButton>
  )
}

const TeamNodeEditor = forwardRef<HTMLElement, TeamNodeEditorProps>(function TeamNodeEditorBody({
  node,
  depth,
  path,
  errors,
  collapsedIds,
  onToggleId,
  onChange,
  onDelete,
}, ref) {
  const present = useIsPresent()
  const label = depth === 2 ? 'Отдел' : 'Подразделение'
  const collapsed = collapsedIds.has(node.id)
  return (
    <motion.article ref={ref} layout={false} inert={!present} initial={{ opacity: 0 }}
      animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.12, ease: easeOut } }}
      transition={{ opacity: { duration: 0.18, ease: easeOut }, layout: layoutSpring }}
      className={`td-team-node td-team-node-level-${depth}${collapsed ? ' is-collapsed' : ''}`}>
      <header className="td-node-heading">
        <strong>{nonBreakingText(label)}</strong>
        <div className="td-node-actions">
          <ActionIconButton label={`Удалить: ${node.name || label}`} src="trash.svg" onClick={onDelete} />
          <ActionIconButton
            label={collapsed ? 'Развернуть карточку' : 'Свернуть карточку'}
            src="chevron-down.svg"
            onClick={() => onToggleId(node.id)}
            expanded={!collapsed}
          />
        </div>
      </header>
      <Disclosure open={!collapsed}>
        <div className="td-node-fields">
          <div className="td-field-group">
            <TextInput label={depth === 2 ? "Название отдела" : "Название подразделения"} value={node.name} onChange={name => onChange(current => ({ ...current, name }))} error={errors[`${path}.name`]} />
          </div>
          <EditField label="Описание" value={node.description} onChange={description => onChange(current => ({ ...current, description }))} path={`${path}.description`} errors={errors} />
          <div className="td-leader-divider" />
          <LeaderEditor value={node} path={path} errors={errors} onChange={(key, value) => onChange(current => ({ ...current, [key]: value }))} />
          {depth < 3 && <div className="td-team-node-children" hidden={node.children.length === 0 && !present}>
            <AnimatePresence initial={false} mode="popLayout">
              {node.children.map((child, index) => (
                <TeamNodeEditor key={child.id} node={child} depth={depth + 1} path={`${path}.children.${index}`}
                  errors={errors} collapsedIds={collapsedIds} onToggleId={onToggleId}
                  onChange={update => onChange(current => ({ ...current, children: updateTeamNode(current.children, child.id, update) }))}
                  onDelete={() => onChange(current => ({ ...current, children: current.children.filter(entry => entry.id !== child.id) }))}
                />
              ))}
            </AnimatePresence>
          </div>}
          {depth < 3 && <DrawerButton className="td-button td-button-outline td-add-button" type="button" onClick={() => onChange(current => ({ ...current, children: [...current.children, createBlankTeamNode()] }))}>Добавить подразделение</DrawerButton>}
        </div>
      </Disclosure>
    </motion.article>
  )
})

type TeamNodeEditorProps = {
  node: TeamNode
  depth: number
  path: string
  errors: FieldErrors
  collapsedIds: Set<string>
  onToggleId: (id: string) => void
  onChange: (update: (node: TeamNode) => TeamNode) => void
  onDelete: () => void
}
function SectionHeading({ title, expanded, onToggle }: { title: string; expanded: boolean; onToggle: () => void }) {
  return (
    <DrawerButton className="td-section-heading" type="button" aria-expanded={expanded} onClick={onToggle}>
      <span>{nonBreakingText(title)}</span>
      <Chevron expanded={expanded} src={`${drawerAsset}chevron-down.svg`} />
    </DrawerButton>
  )
}

function TeamEditor({
  team,
  errors,
  collapsedSections,
  collapsedCards,
  onToggleSection,
  onToggleCard,
  onChange,
}: {
  team: Team
  errors: FieldErrors
  collapsedSections: { about: boolean; goals: boolean }
  collapsedCards: Set<string>
  onToggleSection: (section: 'about' | 'goals') => void
  onToggleCard: (id: string) => void
  onChange: (update: (team: Team) => Team) => void
}) {
  const infoOnly = isInfoOnlyTeam(team.id)
  const updateRootText = (key: 'about' | 'requests' | 'superpower' | 'space' | 'contacts' | 'outsideWork' | 'inspiration' | 'proudOf' | 'nextYear' | 'wish2027', value: string) => {
    onChange(current => ({ ...current, [key]: value }))
  }
  const updateLeader = (key: 'leaderName' | 'role' | 'user' | keyof ContactFields, value: string) => {
    onChange(current => ({ ...current, [key]: value }))
  }

  return (
    <div className="td-edit-form">
      <div className="td-form-title" tabIndex={-1}>
        <h1>{infoOnly ? 'Расскажите о себе' : 'Расскажите о команде'}</h1>
        {!infoOnly && <p>{nonBreakingText('Вы можете в любой момент добавить и изменить данные о вашей команде, поделиться контактами для коллег и уточнить направления работы.')}</p>}
      </div>
      <section className="td-form-section">
        {<SectionHeading title={infoOnly ? "Обо мне" : "О команде"} expanded={!collapsedSections.about} onToggle={() => onToggleSection('about')} />}
        <Disclosure open={!collapsedSections.about}>
          <div className="td-root-team-card">
            {<LeaderEditor value={team} path="" errors={errors} onChange={updateLeader} />}
            <div className="td-edit-copy-fields">
              <EditField label={infoOnly ? "За что отвечаю" : "Чем занимается команда"} value={team.about} onChange={value => updateRootText('about', value)} path="about" errors={errors} />
              <EditField label="С чем можно обращаться" value={team.requests} onChange={value => updateRootText('requests', value)} path="requests" errors={errors} />
              <EditField label={infoOnly ? "Моя суперсила" : "Суперсила"} value={team.superpower} onChange={value => updateRootText('superpower', value)} path="superpower" errors={errors} />
              {!infoOnly && <><h3>Пространство команды</h3><TextInput label="Где находится" value={team.space} onChange={value => updateRootText('space', value)} /><TextInput label="Ссылка на пространство" value={team.spaceUrl ?? ''} onChange={spaceUrl => onChange(current => ({...current, spaceUrl}))} /></>}
              {infoOnly && <><EditField label="За пределами работы" value={team.outsideWork ?? ""} onChange={value => updateRootText("outsideWork", value)} path="outsideWork" errors={errors} /><EditField label="Что вдохновляет меня" value={team.inspiration ?? ""} onChange={value => updateRootText("inspiration", value)} path="inspiration" errors={errors} /></>}
              <h3>Контакты для связи</h3>{team.contacts && <EditField label="Ранее сохранённые контакты" value={team.contacts} onChange={value => updateRootText('contacts', value)} path="contacts" errors={errors} />}{team.contactPeople?.map(person => <ContactEditor key={person.id} person={person} collapsed={collapsedCards.has(person.id)} onToggle={() => onToggleCard(person.id)} onDelete={() => onChange(current => ({...current, contactPeople: current.contactPeople?.filter(p => p.id !== person.id)}))} onChange={updated => onChange(current => ({...current, contactPeople: current.contactPeople?.map(p => p.id === updated.id ? updated : p)}))} />)}<DrawerButton className="td-button td-button-outline td-add-button" type="button" onClick={() => onChange(current => ({...current, contactPeople: [...(current.contactPeople ?? []), {id: crypto.randomUUID(), name: ''}]}))}>Добавить контакт</DrawerButton>
            </div>
            {!infoOnly && <>
              <h3>Структура команды</h3><p>Укажите отделы и подразделения внутри команды</p><div className="td-subteam-list">
                <AnimatePresence initial={false} mode="popLayout">
                {team.children.map((node, index) => (
                  <TeamNodeEditor
                    key={node.id}
                    node={node}
                    depth={2}
                    path={`children.${index}`}
                    errors={errors}
                    collapsedIds={collapsedCards}
                    onToggleId={onToggleCard}
                    onChange={update => onChange(current => ({ ...current, children: updateTeamNode(current.children, node.id, update) }))}
                    onDelete={() => onChange(current => ({ ...current, children: current.children.filter(child => child.id !== node.id) }))}
                  />
                ))}
                </AnimatePresence>
              </div>
            <DrawerButton className="td-button td-button-outline td-add-button" type="button" onClick={() => onChange(current => ({ ...current, children: [...current.children, createBlankTeamNode()] }))}>
              Добавить отдел
            </DrawerButton>
            </>}
          </div>
        </Disclosure>
      </section>
      {<section className="td-form-section">
        <SectionHeading title="Итоги года" expanded={!collapsedSections.goals} onToggle={() => onToggleSection('goals')} />
        <Disclosure open={!collapsedSections.goals}>
          <div className="td-achievement-list td-achievement-list-edit">
            <AnimatePresence initial={false} mode="popLayout">{team.achievements.map((achievement, index) => {
              const collapsed = collapsedCards.has(achievement.id)
              return (
                <motion.article layout={false} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.12, ease: easeOut } }}
                  transition={{ opacity: { duration: 0.18, ease: easeOut }, layout: layoutSpring }}
                  className={`td-achievement-card${collapsed ? ' is-collapsed' : ''}`} key={achievement.id}>
                  <header className="td-achievement-heading">
                    <strong>Достижение {index + 1}</strong>
                    <div className="td-node-actions">
                      <ActionIconButton
                        label={`Удалить достижение ${index + 1}`}
                        src="trash.svg"
                        onClick={() => onChange(current => ({ ...current, achievements: current.achievements.filter(item => item.id !== achievement.id) }))}
                      />
                      <ActionIconButton
                        label={collapsed ? 'Развернуть достижение' : 'Свернуть достижение'}
                        src="chevron-down.svg"
                        expanded={!collapsed}
                        onClick={() => onToggleCard(achievement.id)}
                      />
                    </div>
                  </header>
                  <Disclosure open={!collapsed}>
                    <div className="td-achievement-fields">
                      <TextInput
                        label="Заголовок итога"
                        value={achievement.title}
                        onChange={title => onChange(current => ({ ...current, achievements: current.achievements.map(item => item.id === achievement.id ? { ...item, title } : item) }))}
                        error={errors[`achievements.${index}.title`]}
                      />
                      <EditField
                        label="Описание итога"
                        value={achievement.description}
                        onChange={description => onChange(current => ({ ...current, achievements: current.achievements.map(item => item.id === achievement.id ? { ...item, description } : item) }))}
                        path={`achievements.${index}.description`}
                        errors={errors}
                      />
                    </div>
                  </Disclosure>
                </motion.article>
              )
            })}</AnimatePresence>
            <DrawerButton className="td-button td-button-outline td-add-button" type="button" onClick={() => onChange(current => ({ ...current, achievements: [...current.achievements, createBlankAchievement()] }))}>
              Добавить достижение
            </DrawerButton>
            {infoOnly && <><EditField label="Чем горжусь в 2026 году" value={team.proudOf ?? ""} onChange={value => updateRootText("proudOf", value)} path="proudOf" errors={errors} /><EditField label="Чего жду от 2027 года" value={team.nextYear ?? ""} onChange={value => updateRootText("nextYear", value)} path="nextYear" errors={errors} /></>}
            <EditField label="Пожелание коллегам на 2027 год" value={team.wish2027 ?? ""} onChange={value => updateRootText("wish2027", value)} path="wish2027" errors={errors} />
          </div>
        </Disclosure>
      </section>}
    </div>
  )
}

export function TeamDrawer({ teamId, csrfToken, trigger, onClose, onSaved }: {
  teamId: string
  csrfToken: string
  trigger: HTMLElement | null
  onClose: () => void
  onSaved: () => void
}) {
  const panelRef = useRef<HTMLElement>(null)
  const confirmRef = useRef<HTMLElement>(null)
  const confirmTrigger = useRef<HTMLElement | null>(null)
  const reduce = useReducedMotion()
  const dragControls = useDragControls()
  const [compact, setCompact] = useState(() => matchMedia(sheetQuery).matches)
  useEffect(() => {
    const query = matchMedia(sheetQuery)
    const update = () => setCompact(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  useEffect(() => {
    const viewport = window.visualViewport
    const layer = panelRef.current?.parentElement
    if (!compact || !viewport || !layer) return
    // Keep the footer above the software keyboard without constraining browser zoom.
    const reset = () => {
      layer.style.removeProperty('--td-viewport-height')
      layer.style.removeProperty('--td-viewport-top')
    }
    const resize = () => {
      if (viewport.scale !== 1) return reset()
      layer.style.setProperty('--td-viewport-height', `${viewport.height}px`)
      layer.style.setProperty('--td-viewport-top', `${viewport.offsetTop}px`)
    }
    resize()
    viewport.addEventListener('resize', resize)
    viewport.addEventListener('scroll', resize)
    return () => {
      viewport.removeEventListener('resize', resize)
      viewport.removeEventListener('scroll', resize)
      reset()
    }
  }, [compact])
  const [record, setRecord] = useState<TeamRecord>()
  const [draft, setDraft] = useState<Team>()
  const [activeTab, setActiveTab] = useState<DrawerTab>('about')
  const [editing, setEditing] = useState(false)
  const [collapsedSections, setCollapsedSections] = useState({ about: false, goals: false })
  const [collapsedCards, setCollapsedCards] = useState<Set<string>>(new Set())
  const [errors, setErrors] = useState<FieldErrors>({})
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [closing, setClosing] = useState(false)
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null)

  useEffect(() => {
    if (!confirmAction) return
    const previous = confirmTrigger.current
    confirmRef.current?.querySelector('button')?.focus()
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true })
    }
  }, [confirmAction])

  const current = draft ?? record?.team
  const dirty = Boolean(editing && draft && record && hasChanges(draft, record.team))

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const loadTeam = useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    setMessage('')
    try {
      const latest = await getTeam(teamId, signal)
      if (signal?.aborted) return
      setRecord(latest)
      setDraft(cloneTeam(latest.team))
      setErrors({})
    } catch {
      if (signal?.aborted) return
      setMessage('Не удалось загрузить данные команды. Проверьте соединение и попробуйте ещё раз.')
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [teamId])

  const opened = useRef(false)
  useEffect(() => {
    const controller = new AbortController()
    void loadTeam(controller.signal)
    return () => controller.abort()
  }, [loadTeam])
  useEffect(() => {
    if (!opened.current) {
      playSound('drawer')
      opened.current = true
    }
  }, [])

  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true })
  }, [])

  const showConfirmation = useCallback((action: NonNullable<ConfirmAction>, source?: HTMLElement) => {
    confirmTrigger.current = source ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
    setConfirmAction(action)
  }, [])

  const finishClose = useCallback(() => {
    playSound('close')
    setClosing(true)
  }, [])

  const requestClose = useCallback(() => {
    if (saving) return
    if (dirty) {
      showConfirmation('close')
      return
    }
    finishClose()
  }, [dirty, saving, finishClose, showConfirmation])

  function onPanelKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      if (confirmAction) setConfirmAction(null)
      else requestClose()
      return
    }
    if (event.key !== 'Tab') return
    const panel = confirmRef.current ?? panelRef.current
    if (!panel) return
    const focusable = findFocusable(panel)
    if (!focusable.length) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  function beginEdit() {
    if (!record) return
    setDraft(cloneTeam(record.team))
    setEditing(true)
    setErrors({})
    setMessage('')
    setCollapsedSections({ about: false, goals: false })
    setCollapsedCards(new Set())
    requestAnimationFrame(() => panelRef.current?.querySelector<HTMLElement>('.td-form-title')?.scrollIntoView({ block: 'start' }))
  }

  function cancelEdit(source: HTMLElement) {
    if (dirty) {
      showConfirmation('cancel-edit', source)
      return
    }
    if (record) setDraft(cloneTeam(record.team))
    setEditing(false)
    setMessage('')
    setErrors({})
  }

  async function save() {
    if (!record || !draft || saving) return
    const parsed = teamSchema.safeParse(draft)
    if (!parsed.success) {
      playSound('error')
      setErrors(Object.fromEntries(parsed.error.issues.map(issue => [issue.path.join('.'), issue.message])))
      setMessage('Проверьте обязательные поля, отмеченные красным.')
      setCollapsedSections({ about: false, goals: false })
      setCollapsedCards(new Set())
      const firstPath = parsed.error.issues[0]?.path.map(String).join('.')
      requestAnimationFrame(() => {
        if (!firstPath) return
        const field = panelRef.current?.querySelector<HTMLElement>(`[name="${CSS.escape(firstPath)}"]`)
        field?.focus({ preventScroll: true })
        field?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
      })
      return
    }
    setSaving(true)
    setMessage('')
    try {
      const saved = await patchTeam(teamId, record.revision, parsed.data, csrfToken)
      setRecord(saved)
      setDraft(cloneTeam(saved.team))
      setEditing(false)
      setErrors({})
      playSound('saved')
      onSaved()
    } catch (error) {
      playSound('error')
      if (error instanceof ApiError && error.status === 401) {
        setMessage('Сессия завершилась. После входа нажмите «Сохранить» ещё раз.')
      } else if (error instanceof ApiError && error.status === 409) {
        setMessage('Команду изменили в другой сессии. Ваш черновик сохранён. Загрузите актуальную версию, чтобы сравнить изменения.')
      } else if (error instanceof ApiError && error.status === 400) {
        const issues = Array.isArray(error.payload.issues) ? error.payload.issues as Array<{ path?: unknown[]; message?: string }> : []
        setErrors(Object.fromEntries(issues.map(issue => [(issue.path ?? []).join('.'), issue.message ?? 'Проверьте поле'])))
        setMessage('Сервер не принял форму. Проверьте поля и попробуйте ещё раз.')
      } else {
        setMessage('Не удалось сохранить изменения. Черновик остался открыт.')
      }
    } finally {
      setSaving(false)
    }
  }

  function confirmDiscard() {
    const action = confirmAction
    setConfirmAction(null)
    if (action === 'close') finishClose()
    else if (action === 'cancel-edit') {
      if (record) setDraft(cloneTeam(record.team))
      setEditing(false)
      setErrors({})
      setMessage('')
    } else if (action === 'reload-latest') {
      void loadTeam()
    }
  }

  function changeDraft(update: (team: Team) => Team) {
    setDraft(currentDraft => currentDraft ? update(currentDraft) : currentDraft)
    if (Object.keys(errors).length) setErrors({})
    if (message) setMessage('')
  }

  if (typeof document === 'undefined') return null
  return createPortal(
    <div className="td-layer">
      <AnimatePresence onExitComplete={() => { onClose(); trigger?.focus({ preventScroll: true }) }}>
      {!closing && <motion.button key="backdrop" className="td-backdrop" type="button" aria-label="Закрыть окно команды" onClick={requestClose} tabIndex={-1}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2, ease: easeOut } }}
        transition={{ duration: 0.25, ease: easeOut }} />}
      {!closing && <motion.section key="panel" layoutRoot
        className={`td-panel${editing ? ' is-editing' : ''}`}
        ref={panelRef}
        transformTemplate={compact ? undefined : drawerTransform}
        initial={reduce ? { opacity: 0, x: 0, y: 0 } : compact ? { y: drawerOffscreen } : { x: drawerOffscreen }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        exit={reduce ? { opacity: 0, transition: { duration: 0.15, ease: easeOut } } : compact ? { y: drawerOffscreen, transition: slideOut } : { x: drawerOffscreen, transition: slideOut }}
        transition={reduce ? { duration: 0.2, ease: easeOut } : slideIn}
        drag={confirmAction || saving ? false : compact ? 'y' : 'x'}
        dragControls={dragControls}
        dragListener={false}
        dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
        dragElastic={reduce ? 0 : compact ? { top: 0.04, bottom: 1 } : { left: 0.04, right: 1 }}
        dragMomentum={false}
        dragTransition={{ bounceStiffness: layoutSpring.stiffness, bounceDamping: layoutSpring.damping }}
        onPointerDown={event => {
          if (compact) return
          if (reduce || confirmAction || saving || event.pointerType === 'mouse') return
          if (event.target instanceof Element && event.target.closest('input, textarea, select, button, a, [contenteditable], [role="slider"]')) return
          dragControls.start(event)
        }}
        onDragEnd={(_, info) => {
          const offset = compact ? info.offset.y : info.offset.x
          const velocity = compact ? info.velocity.y : info.velocity.x
          const size = compact ? panelRef.current?.offsetHeight : panelRef.current?.offsetWidth
          const fastSwipe = velocity > 500 && (!compact || offset > 12)
          if (fastSwipe || offset > (size ?? 320) * (compact ? 0.25 : 0.35)) requestClose()
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={current ? "team-drawer-team-name" : undefined}
        aria-label={current ? undefined : "Информация о команде"}
        onClickCapture={event => {
          if (event.target instanceof Element && event.target.closest('.td-button, .td-edit-trigger, .td-icon-button, .td-section-heading')) {
            playSound('tap')
          }
        }}
        onKeyDown={onPanelKeyDown}
        tabIndex={-1}
      >
        {compact && <div className="td-sheet-handle" aria-hidden="true"
          onPointerDown={event => {
            if (confirmAction || saving || !event.isPrimary || event.button !== 0) return
            dragControls.start(event)
          }} />}
        <div className="td-top-actions" inert={Boolean(confirmAction)}>
          {!editing && record && <DrawerButton className="td-edit-trigger" type="button" onClick={beginEdit}>Редактировать</DrawerButton>}
          <DrawerButton className="ui-icon-button td-close-button" type="button" aria-label="Закрыть" onClick={requestClose}>
            <img src={`${drawerAsset}close.svg`} alt="" />
          </DrawerButton>
        </div>
        <motion.div className="td-scroll-area" layoutScroll inert={Boolean(confirmAction) || saving}>
          {loading && <div className="td-loading" role="status">Загружаем данные команды…</div>}
          {!loading && !record && (
            <div className="td-load-error" role="alert">
              <p>{nonBreakingText(message)}</p>
              <DrawerButton className="td-button td-button-outline" type="button" onClick={() => void loadTeam()}>Попробовать ещё раз</DrawerButton>
            </div>
          )}
          {current && (
            <>
              <Ticket team={current} />
              {editing ? (
                <LayoutGroup><TeamEditor
                  team={draft ?? current}
                  errors={errors}
                  collapsedSections={collapsedSections}
                  collapsedCards={collapsedCards}
                  onToggleSection={section => setCollapsedSections(value => ({ ...value, [section]: !value[section] }))}
                  onToggleCard={id => setCollapsedCards(value => toggleSetValue(value, id))}
                  onChange={changeDraft}
                /></LayoutGroup>
              ) : (
                <>
                  <TabBar personal={isInfoOnlyTeam(current.id)} active={activeTab} onChange={tab => {
                    if (tab !== activeTab) playSound('select')
                    setActiveTab(tab)
                  }} />
                  <TabContent activeKey={activeTab}>
                    {activeTab === 'about' ? <AboutView team={current} /> : <GoalsView team={current} />}
                  </TabContent>
                </>
              )}
              <AnimatePresence>{message && <motion.p className="td-status is-error" role="status" layout={!reduce}
                initial={{ opacity: 0, y: reduce ? 0 : -6 }} animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: reduce ? 0 : -4, transition: contentOut }}
                transition={{ ...contentIn, layout: layoutSpring }}>
                {nonBreakingText(message)}
              </motion.p>}</AnimatePresence>
              {message.includes('изменили в другой сессии') && (
                <DrawerButton className="td-button td-button-outline td-reload-latest" type="button" onClick={() => showConfirmation('reload-latest')}>Загрузить актуальную версию</DrawerButton>
              )}
            </>
          )}
        </motion.div>
        {editing && (
          <footer className="td-edit-footer" inert={Boolean(confirmAction)}>
            <DrawerButton className="td-button td-button-outline" type="button" onClick={event => cancelEdit(event.currentTarget)} disabled={saving}>Отменить</DrawerButton>
            <DrawerButton className="td-button td-button-light" type="button" onClick={() => void save()} disabled={saving} aria-busy={saving}>
              {saving && <span className="td-button-spinner" aria-hidden="true" />}
              {saving ? 'Сохраняем…' : 'Сохранить'}
            </DrawerButton>
          </footer>
        )}
        {confirmAction && (
          <div className="td-confirm-scrim">
            <section ref={confirmRef} className="td-confirm motion-reveal" role="alertdialog" aria-modal="true" aria-labelledby="td-confirm-title" aria-describedby="td-confirm-copy">
              <h2 id="td-confirm-title">Несохранённые изменения</h2>
              <p id="td-confirm-copy">{nonBreakingText('Черновик останется только в этой форме. Продолжить без него?')}</p>
              <div className="td-confirm-actions">
                <DrawerButton className="td-button td-button-outline" type="button" onClick={() => setConfirmAction(null)}>Продолжить</DrawerButton>
                <DrawerButton className="td-button td-button-light" type="button" onClick={confirmDiscard}>
                  {confirmAction === 'reload-latest' ? 'Загрузить' : 'Не сохранять'}
                </DrawerButton>
              </div>
            </section>
          </div>
        )}
      </motion.section>}
      </AnimatePresence>
    </div>,
    document.body,
  )
}
