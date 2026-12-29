import type { ComponentPropsWithoutRef } from 'react'
import { workspaceHref, type Surface, type Destination, type ModuleItem } from '../lib/workspace-navigation'

type LinkProps = Omit<ComponentPropsWithoutRef<'a'>, 'href'> & {
  to: Destination
  from?: Surface
  current?: Destination
}
export function WorkspaceLink({ to, from, current, ...props }: LinkProps) {
  return <a {...props} href={workspaceHref(to, from)} aria-current={to === current ? 'page' : undefined} />
}
export function WorkspaceLinks({
  items,
  from,
  current,
}: {
  items: readonly ModuleItem[]
  from?: Surface
  current?: Destination
}) {
  return (
    <>
      {items.map(([id, label]) => (
        <WorkspaceLink key={id} from={from} to={id} current={current}>
          {label}
        </WorkspaceLink>
      ))}
    </>
  )
}
