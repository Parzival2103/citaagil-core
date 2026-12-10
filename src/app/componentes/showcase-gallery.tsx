'use client'

import { useState } from 'react'
import { Inbox, Package } from 'lucide-react'
import { formatMoney, parseMoney } from '@citaagil/platform/money'
import { ToastProvider, useToast } from '@citaagil/platform/toast'
import { Amount } from '@citaagil/platform/ui/amount'
import { Badge } from '@citaagil/platform/ui/badge'
import { Button } from '@citaagil/platform/ui/button'
import { Callout } from '@citaagil/platform/ui/callout'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@citaagil/platform/ui/card'
import { DataList } from '@citaagil/platform/ui/data-list'
import { DateMark } from '@citaagil/platform/ui/date-mark'
import { EmptyState } from '@citaagil/platform/ui/empty-state'
import { Field } from '@citaagil/platform/ui/field'
import { FormAlert } from '@citaagil/platform/ui/form-alert'
import { IllustratedEmpty } from '@citaagil/platform/ui/illustrated-empty'
import { Input } from '@citaagil/platform/ui/input'
import { KpiCard } from '@citaagil/platform/ui/kpi'
import { ScheduleRow } from '@citaagil/platform/ui/schedule-row'
import { Section } from '@citaagil/platform/ui/section'
import { SegmentedControl } from '@citaagil/platform/ui/segmented-control'
import { Sheet } from '@citaagil/platform/ui/sheet'
import { PageSkeleton } from '@citaagil/platform/ui/skeleton'
import { Surface, listStackClass, raisedRowClass } from '@citaagil/platform/ui/surface'
import { Table, TBody, Td, Th, THead, Tr } from '@citaagil/platform/ui/table'
import { Tabs } from '@citaagil/platform/ui/tabs'

function ShowcaseInner() {
  const toast = useToast()
  const [tab, setTab] = useState('botones')
  const [sheetOpen, setSheetOpen] = useState(false)

  return (
    <div className="space-y-10">
      <Section id="muestra-callout" title="Callout y badges">
        <div className="space-y-3">
          <Callout tone="info">
            Muestra de `@citaagil/platform` — componentes interactivos abajo.
          </Callout>
          <div className="flex flex-wrap gap-2">
            <Badge>neutral</Badge>
            <Badge tone="primary" filled>
              primary
            </Badge>
            <Badge tone="success" filled>
              success
            </Badge>
            <Badge tone="warning" filled>
              warning
            </Badge>
            <Badge tone="danger" filled>
              danger
            </Badge>
          </div>
        </div>
      </Section>

      <Section id="muestra-botones" title="Botones y toast">
        <div className="flex flex-wrap gap-2">
          <Button type="button">Default</Button>
          <Button type="button" variant="outline">
            Outline
          </Button>
          <Button type="button" variant="secondary">
            Secondary
          </Button>
          <Button type="button" variant="ghost">
            Ghost
          </Button>
          <Button type="button" variant="destructive">
            Destructive
          </Button>
          <Button type="button" loading>
            Loading
          </Button>
          <Button type="button" onClick={() => toast('Aviso de demostración')}>
            Mostrar toast
          </Button>
          <Button type="button" variant="outline" onClick={() => setSheetOpen(true)}>
            Abrir sheet
          </Button>
        </div>
      </Section>

      <Section id="muestra-campos" title="Campos">
        <Surface className="grid max-w-md gap-4">
          <Field label="Nombre" htmlFor="demo-name" hint="Texto libre">
            <Input name="name" defaultValue="Demo" />
          </Field>
          <Field label="Con error" htmlFor="demo-error" error="Campo requerido">
            <Input name="error" />
          </Field>
          <FormAlert tone="success" message="Guardado de ejemplo" />
          <p className="text-sm text-muted-foreground">
            Importe: <Amount value={parseMoney('1,250.50')} /> (
            {formatMoney(parseMoney('1,250.50'))})
          </p>
        </Surface>
      </Section>

      <Section id="muestra-kpis" title="KPIs">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KpiCard label="Ingresos" value={formatMoney(parseMoney('45,200.00'))} tone="success" />
          <KpiCard label="Pendientes" value="7" tone="warning" />
          <KpiCard label="Activos" value="19" tone="primary" />
          <KpiCard label="Clientes" value="112" tone="lilac" />
        </div>
      </Section>

      <Section id="muestra-tabs" title="Tabs y segmentado">
        <Tabs
          label="Secciones de muestra"
          tabs={[
            { id: 'botones', label: 'Resumen', short: 'Res.' },
            { id: 'lista', label: 'Lista', short: 'Lista' },
            { id: 'vacio', label: 'Vacío', short: 'Vacío' },
          ]}
          value={tab}
          onValueChange={setTab}
        >
          {tab === 'botones' ? (
            <p className="text-sm text-muted-foreground">Panel de tabs — resumen de la muestra.</p>
          ) : null}
          {tab === 'lista' ? (
            <DataList
              label="Ejemplos"
              items={[
                { id: '1', title: 'Fila uno', meta: 'Meta de ejemplo', trailing: 'Hoy' },
                { id: '2', title: 'Fila dos', meta: 'Otra meta', href: '/componentes' },
              ]}
            />
          ) : null}
          {tab === 'vacio' ? (
            <EmptyState
              title="Sin resultados"
              description="Estado vacío del kit UI."
              action={
                <Button type="button" variant="outline">
                  Acción
                </Button>
              }
            />
          ) : null}
        </Tabs>
        <div className="mt-4 max-w-sm">
          <SegmentedControl
            label="Vista"
            appearance="soft"
            items={[
              { href: '/componentes', label: 'Muestra', active: true },
              { href: '/', label: 'Inicio', active: false },
            ]}
          />
        </div>
      </Section>

      <Section id="muestra-layout" title="Surface, card, tabla">
        <div className="grid gap-4 lg:grid-cols-2">
          <Surface>
            <ul className={listStackClass}>
              <li className={raisedRowClass}>
                <span className="font-medium">Fila elevada</span>
              </li>
              <li className={raisedRowClass}>
                <span className="font-medium">Otra fila</span>
              </li>
            </ul>
          </Surface>
          <Card>
            <CardHeader>
              <CardTitle>Card</CardTitle>
              <CardDescription>Componente card del kit.</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">Contenido de ejemplo.</p>
            </CardContent>
          </Card>
        </div>
        <div className="mt-4 overflow-x-auto">
          <Table>
            <THead>
              <Tr>
                <Th>Concepto</Th>
                <Th>Importe</Th>
              </Tr>
            </THead>
            <TBody>
              <Tr>
                <Td>Anticipo</Td>
                <Td>
                  <Amount value={parseMoney('5,000.00')} />
                </Td>
              </Tr>
              <Tr>
                <Td>Saldo</Td>
                <Td>
                  <Amount value={parseMoney('12,500.00')} />
                </Td>
              </Tr>
            </TBody>
          </Table>
        </div>
      </Section>

      <Section id="muestra-agenda" title="Fecha y agenda">
        <div className="flex flex-wrap items-start gap-4">
          <DateMark date="2026-03-15" className="size-16 p-2" />
          <div className="min-w-0 flex-1">
            <ScheduleRow
              date="2026-03-15"
              title="Evento de muestra"
              aside="Ana"
              meta="Confirmado"
              detail="Salón demo · 16:00–22:00"
              mark="border-l-info"
            />
          </div>
        </div>
      </Section>

      <Section id="muestra-vacios" title="Estados vacíos y skeleton">
        <div className="grid gap-4 lg:grid-cols-2">
          <IllustratedEmpty
            compact
            icon={<Package className="size-8" />}
            title="Nada que mostrar"
            description="IllustratedEmpty del kit."
            action={
              <Button type="button" variant="outline">
                Crear
              </Button>
            }
          />
          <div className="rounded-card bg-card p-4 ring-1 ring-foreground/10">
            <div className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
              <Inbox className="size-4" /> Skeleton
            </div>
            <PageSkeleton />
          </div>
        </div>
      </Section>

      <Sheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title="Sheet de muestra"
        description="Panel lateral / inferior del kit UI."
        footer={
          <Button type="button" className="w-full" onClick={() => setSheetOpen(false)}>
            Cerrar
          </Button>
        }
      >
        <p className="text-sm text-muted-foreground">
          Contenido del sheet. En escritorio se ancla a la derecha; en móvil sube desde abajo.
        </p>
      </Sheet>
    </div>
  )
}

export function ShowcaseGallery() {
  return (
    <ToastProvider>
      <ShowcaseInner />
    </ToastProvider>
  )
}
