interface TitleBarProps {
  familyName: string
  saving: boolean
  statusLabel?: string
  tone?: 'ok' | 'busy' | 'error'
}

export function TitleBar({ familyName, saving, statusLabel, tone }: TitleBarProps) {
  const platform = window.familyApi.platform
  const dotTone = tone ?? (saving ? 'busy' : 'ok')
  const label = statusLabel ?? (saving ? '正在保存…' : '已保存至本机')

  return (
    <header className="titlebar" data-platform={platform}>
      <div className="titlebar__brand">
        <span className="seal-mark seal-mark--tiny" aria-hidden="true">
          谱
        </span>
        <span className="titlebar__app">宗谱</span>
        <span className="titlebar__separator" aria-hidden="true" />
        <span className="titlebar__family">{familyName}</span>
      </div>
      <div className="titlebar__status" role="status" aria-live="polite">
        <span className={`titlebar__dot titlebar__dot--${dotTone}`} aria-hidden="true" />
        {label}
      </div>
    </header>
  )
}
