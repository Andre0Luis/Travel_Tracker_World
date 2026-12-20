import logoLight from '../assets/brand/logo-horizontal-claro.svg'
import logoDark from '../assets/brand/logo-horizontal-escuro.svg'
import symbol from '../assets/brand/simbolo.svg'

export function Logo({ className = 'logo' }: { className?: string }) {
  return (
    <picture>
      <source srcSet={logoDark} media="(prefers-color-scheme: dark)" />
      <img src={logoLight} alt="Travel Tracker World" className={className} />
    </picture>
  )
}

export function Symbol({ className }: { className?: string }) {
  return <img src={symbol} alt="" className={className} />
}
