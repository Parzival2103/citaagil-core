import Link from 'next/link'
import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from 'cn'
import { Table, TBody, Td, Th, THead, Tr } from './table'
import { listStackClass, raisedRowClass } from './surface'

export type DataListItem = {
  id: string
  title: ReactNode
  meta?: ReactNode
  trailing?: ReactNode
  href?: string
  cells?: ReactNode[]
}

export function DataList({
  items,
  empty,
  columns,
  label,
}: {
  items: DataListItem[]
  empty?: ReactNode
  columns?: string[]
  label?: string
}) {
  if (items.length === 0) return <>{empty ?? null}</>

  const list = (
    <ul className={cn(listStackClass, columns && 'lg:hidden')}>
      {items.map((item) => {
        const body = (
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold [overflow-wrap:anywhere]">
              {item.title}
            </span>
            {item.meta ? (
              <span className="block text-sm text-muted-foreground">{item.meta}</span>
            ) : null}
            {item.trailing}
          </span>
        )
        return (
          <li key={item.id}>
            {item.href ? (
              <Link href={item.href} className={raisedRowClass}>
                {body}
                <ChevronRight
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </Link>
            ) : (
              <div className={raisedRowClass}>{body}</div>
            )}
          </li>
        )
      })}
    </ul>
  )

  if (!columns) return list

  return (
    <>
      {list}
      <div className="hidden lg:block">
        <Table {...(label ? { caption: label } : {})}>
          <THead>
            <Tr>
              {columns.map((col) => (
                <Th key={col}>{col}</Th>
              ))}
            </Tr>
          </THead>
          <TBody>
            {items.map((item) => (
              <Tr key={item.id}>
                {(item.cells ?? [item.title, item.meta, item.trailing]).map((cell, index) => (
                  <Td key={index}>{cell}</Td>
                ))}
              </Tr>
            ))}
          </TBody>
        </Table>
      </div>
    </>
  )
}
