import logoLight from '../assets/brand/logo-horizontal-claro.svg'
import symbol from '../assets/brand/simbolo.svg'

export function Logo({ className = 'logo' }: { className?: string }) {
  return (
    <picture>
      <img src={logoLight} alt="Travel Tracker World" className={className} />
    </picture>
  )
}

export function Symbol({ className }: { className?: string }) {
  return <img src={symbol} alt="" className={className} />
}
