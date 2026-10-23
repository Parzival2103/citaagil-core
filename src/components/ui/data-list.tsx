import Link from 'next/link'
import type { ReactNode } from 'react'
import { Table, TBody, Td, Th, THead, Tr } from './table'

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
    <ul className={columns ? 'lg:hidden' : undefined}>
      {items.map((item) => {
        const body = (
          <>
            <span className="block font-semibold [overflow-wrap:anywhere]">{item.title}</span>
            {item.meta ? (
              <span className="block text-sm text-muted-foreground">{item.meta}</span>
            ) : null}
            {item.trailing}
          </>
        )
        return (
          <li key={item.id} className="border-t border-border">
            {item.href ? (
              <Link href={item.href} className="block min-h-11 py-3">
                {body}
              </Link>
            ) : (
              <div className="min-h-11 py-3">{body}</div>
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
