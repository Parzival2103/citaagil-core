'use client'

import { useState, type ReactNode } from 'react'
import { CalendarDays, CircleDollarSign, Inbox, Package, Users } from 'lucide-react'
import { formatMoney, parseMoney } from '@citaagil/platform/money'
import { MoneyField } from '@citaagil/platform/money-field'
import { PhoneField } from '@citaagil/platform/phone-field'
import { DEFAULT_PRIMARY, PRODUCT_LIGHT, WHATSAPP } from '@citaagil/platform/theme'
import { ToastProvider, useToast } from '@citaagil/platform/toast'
import { Amount } from '@citaagil/platform/ui/amount'
import { Badge } from '@citaagil/platform/ui/badge'
import { Button } from '@citaagil/platform/ui/button'
import { Callout } from '@citaagil/platform/ui/callout'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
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
import { Label } from '@citaagil/platform/ui/label'
import { ScheduleRow } from '@citaagil/platform/ui/schedule-row'
import { Section } from '@citaagil/platform/ui/section'
import { SegmentedControl } from '@citaagil/platform/ui/segmented-control'
import { Sheet } from '@citaagil/platform/ui/sheet'
import { PageSkeleton } from '@citaagil/platform/ui/skeleton'
import {
  Surface,
  insetRowClass,
  listStackClass,
  raisedRowClass,
  raisedStackClass,
  surfacePanelClass,
} from '@citaagil/platform/ui/surface'
import { Table, TBody, Td, Th, THead, Tr } from '@citaagil/platform/ui/table'
import { Tabs } from '@citaagil/platform/ui/tabs'

function Blurb({ children }: { children: ReactNode }) {
  return <p className="mb-3 text-sm text-muted-foreground">{children}</p>
}

function Swatch({ name, color }: { name: string; color: string }) {
  return (
    <div className="min-w-0">
      <div
        className="mb-1.5 h-10 rounded-control ring-1 ring-foreground/10"
        style={{ background: color }}
      />
      <p className="truncate text-xs font-medium">{name}</p>
      <p className="truncate font-mono text-[0.6875rem] text-muted-foreground">{color}</p>
    </div>
  )
}

function ShowcaseInner() {
  const toast = useToast()
  const [tab, setTab] = useState('lista')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [money, setMoney] = useState('1250.50')
  const [phone, setPhone] = useState('5512345678')

  return (
    <div className="space-y-12">
      <Section id="tema" title="Tema">
        <Blurb>Tokens de fábrica (`PRODUCT_LIGHT`) y primario por defecto.</Blurb>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          <Swatch name="primary" color={DEFAULT_PRIMARY} />
          <Swatch name="background" color={PRODUCT_LIGHT.background} />
          <Swatch name="foreground" color={PRODUCT_LIGHT.foreground} />
          <Swatch name="card" color={PRODUCT_LIGHT.card} />
          <Swatch name="muted" color={PRODUCT_LIGHT.muted} />
          <Swatch name="border" color={PRODUCT_LIGHT.border} />
          <Swatch name="success" color={PRODUCT_LIGHT.success} />
          <Swatch name="warning" color={PRODUCT_LIGHT.warning} />
          <Swatch name="danger" color={PRODUCT_LIGHT.danger} />
          <Swatch name="info" color={PRODUCT_LIGHT.info} />
          <Swatch name="lilac" color={PRODUCT_LIGHT.lilac} />
          <Swatch name="whatsapp" color={WHATSAPP} />
        </div>
      </Section>

      <Section id="callouts" title="Callouts">
        <Blurb>Tones: info, warning, danger.</Blurb>
        <div className="grid gap-2">
          <Callout tone="info">Info — estado o tip no bloqueante.</Callout>
          <Callout tone="warning">Warning — atención sin error duro.</Callout>
          <Callout tone="danger">Danger — alerta (role=alert).</Callout>
        </div>
      </Section>

      <Section id="badges" title="Badges">
        <Blurb>Outline y filled · tones: neutral, primary, info, success, warning, danger.</Blurb>
        <div className="flex flex-wrap gap-2">
          {(['neutral', 'primary', 'info', 'success', 'warning', 'danger'] as const).map((tone) => (
            <Badge key={`o-${tone}`} tone={tone}>
              {tone}
            </Badge>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {(['neutral', 'primary', 'info', 'success', 'warning', 'danger'] as const).map((tone) => (
            <Badge key={`f-${tone}`} tone={tone} filled>
              {tone} filled
            </Badge>
          ))}
        </div>
      </Section>

      <Section id="botones" title="Botones">
        <Blurb>Variantes, tamaños, disabled y loading. Toast y sheet se disparan aquí.</Blurb>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button type="button">default</Button>
            <Button type="button" variant="outline">
              outline
            </Button>
            <Button type="button" variant="secondary">
              secondary
            </Button>
            <Button type="button" variant="ghost">
              ghost
            </Button>
            <Button type="button" variant="destructive">
              destructive
            </Button>
            <Button type="button" variant="link">
              link
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm">
              size sm
            </Button>
            <Button type="button" size="default">
              size default
            </Button>
            <Button type="button" size="icon" aria-label="Icono">
              <Package className="size-4" />
            </Button>
            <Button type="button" disabled>
              disabled
            </Button>
            <Button type="button" loading>
              loading
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => toast('Aviso de demostración (4 s)')}>
              Mostrar toast
            </Button>
            <Button type="button" variant="outline" onClick={() => setSheetOpen(true)}>
              Abrir sheet
            </Button>
          </div>
        </div>
      </Section>

      <Section id="campos" title="Campos">
        <Blurb>Field + Input, MoneyField, PhoneField · hint, error, disabled.</Blurb>
        <Surface className="grid max-w-lg gap-4">
          <Field label="Nombre" htmlFor="demo-name" hint="Texto libre" required>
            <Input name="name" defaultValue="Demo Owner" />
          </Field>
          <Field label="Con error" htmlFor="demo-error" error="Campo requerido">
            <Input name="error" />
          </Field>
          <Field label="Deshabilitado" htmlFor="demo-disabled">
            <Input name="disabled" defaultValue="Solo lectura" disabled />
          </Field>
          <div className="grid gap-1.5">
            <Label htmlFor="demo-money">Importe (MoneyField)</Label>
            <MoneyField
              id="demo-money"
              name="money"
              value={money}
              onValueChange={setMoney}
              className="min-h-11"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="demo-phone">Teléfono MX (PhoneField)</Label>
            <PhoneField
              id="demo-phone"
              name="phone"
              value={phone}
              onValueChange={setPhone}
              className="min-h-11"
            />
          </div>
          <FormAlert tone="success" message="Guardado de ejemplo" />
          <FormAlert tone="error" message="Error de ejemplo" />
          <div className="flex flex-wrap gap-4 text-sm">
            <span>
              Amount default: <Amount value={parseMoney(money || '0')} />
            </span>
            <span>
              muted: <Amount value={parseMoney('99.00')} tone="muted" />
            </span>
            <span>
              danger: <Amount value={parseMoney('-25.00', { allowNegative: true })} tone="danger" />
            </span>
          </div>
        </Surface>
      </Section>

      <Section id="kpis" title="KPIs">
        <Blurb>Tones primary/success/info/warning/lilac · con icono, figures y note.</Blurb>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KpiCard
            label="Ingresos"
            value={formatMoney(parseMoney('45,200.00'))}
            tone="success"
            icon={<CircleDollarSign className="size-5" />}
            note="Con icono"
          />
          <KpiCard
            label="Pendientes"
            value="7"
            tone="warning"
            icon={<CalendarDays className="size-5" />}
          />
          <KpiCard
            label="Activos"
            value="19"
            tone="primary"
            icon={<Package className="size-5" />}
            href="/componentes"
          />
          <KpiCard label="Clientes" value="112" tone="lilac" icon={<Users className="size-5" />} />
          <KpiCard label="Info" value="3" tone="info" />
          <KpiCard
            label="Desglose"
            value=""
            tone="primary"
            figures={[
              { label: 'Hoy', value: formatMoney(parseMoney('1,200.00')) },
              { label: 'Mes', value: formatMoney(parseMoney('18,400.00')) },
            ]}
          />
          <KpiCard label="Sin tone" value="42" />
          <KpiCard label="Largo" value={formatMoney(parseMoney('1,238,598.07'))} tone="success" />
        </div>
      </Section>

      <Section id="tabs" title="Tabs">
        <Blurb>Tabs con etiqueta corta en móvil (`short`).</Blurb>
        <Tabs
          label="Paneles de muestra"
          tabs={[
            { id: 'lista', label: 'Lista', short: 'Lista' },
            { id: 'tabla', label: 'Tabla', short: 'Tabla' },
            { id: 'vacio', label: 'Vacío', short: 'Vacío' },
          ]}
          value={tab}
          onValueChange={setTab}
        >
          {tab === 'lista' ? (
            <DataList
              label="Ejemplos"
              items={[
                { id: '1', title: 'Fila con trailing', meta: 'Meta secundaria', trailing: 'Hoy' },
                {
                  id: '2',
                  title: 'Fila con enlace',
                  meta: 'Navega a esta misma página',
                  href: '/componentes',
                },
                { id: '3', title: 'Solo título' },
              ]}
            />
          ) : null}
          {tab === 'tabla' ? (
            <div className="overflow-x-auto">
              <Table>
                <THead>
                  <Tr>
                    <Th>Concepto</Th>
                    <Th>Estado</Th>
                    <Th>Importe</Th>
                  </Tr>
                </THead>
                <TBody>
                  <Tr>
                    <Td>Anticipo</Td>
                    <Td>
                      <Badge tone="success" filled>
                        pagado
                      </Badge>
                    </Td>
                    <Td>
                      <Amount value={parseMoney('5,000.00')} />
                    </Td>
                  </Tr>
                  <Tr>
                    <Td>Saldo</Td>
                    <Td>
                      <Badge tone="warning" filled>
                        pendiente
                      </Badge>
                    </Td>
                    <Td>
                      <Amount value={parseMoney('12,500.00')} />
                    </Td>
                  </Tr>
                  <Tr>
                    <Td>Ajuste</Td>
                    <Td>
                      <Badge tone="danger" filled>
                        anulado
                      </Badge>
                    </Td>
                    <Td>
                      <Amount value={parseMoney('250.00')} tone="danger" />
                    </Td>
                  </Tr>
                </TBody>
              </Table>
            </div>
          ) : null}
          {tab === 'vacio' ? (
            <EmptyState
              title="Sin resultados"
              description="EmptyState con acción opcional."
              action={
                <Button type="button" variant="outline">
                  Limpiar filtros
                </Button>
              }
            />
          ) : null}
        </Tabs>
      </Section>

      <Section id="segmented" title="Segmented control">
        <Blurb>Appearances outline y soft · items con href.</Blurb>
        <div className="grid max-w-md gap-4">
          <SegmentedControl
            label="Outline"
            appearance="outline"
            items={[
              { href: '/componentes', label: 'Muestra', active: true },
              { href: '/', label: 'Inicio', active: false },
              { href: '/usuario', label: 'Usuario', active: false },
            ]}
          />
          <SegmentedControl
            label="Soft"
            appearance="soft"
            stretch
            items={[
              { href: '/componentes', label: 'A', active: true },
              { href: '/configuracion', label: 'B', active: false },
            ]}
          />
        </div>
      </Section>

      <Section id="superficies" title="Superficies y layout">
        <Blurb>
          Surface, surfacePanel, raisedRow/Stack, insetRow · Card del kit · Page/PageHeader
          envuelven esta página.
        </Blurb>
        <div className={surfacePanelClass}>
          <div className="grid gap-4 lg:grid-cols-2">
            <Surface>
              <ul className={listStackClass}>
                <li className={raisedRowClass}>
                  <span className="font-medium">raisedRow</span>
                </li>
                <li className={raisedRowClass}>
                  <span className="text-sm text-muted-foreground">Otra fila elevada</span>
                </li>
              </ul>
              <div className={`${raisedStackClass} mt-3`}>
                <p className="text-sm text-muted-foreground">raisedStack</p>
                <p className="font-medium">Varias líneas en tarjeta</p>
              </div>
              <div className={`${insetRowClass} mt-3`}>
                <span className="text-sm">insetRow dentro de Surface</span>
              </div>
            </Surface>
            <Card>
              <CardHeader>
                <CardTitle>Card</CardTitle>
                <CardDescription>Header, content y footer.</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">Cuerpo de la card.</p>
              </CardContent>
              <CardFooter>
                <Button type="button" size="sm" variant="outline">
                  Acción
                </Button>
              </CardFooter>
            </Card>
          </div>
        </div>
      </Section>

      <Section id="agenda" title="Fecha y agenda">
        <Blurb>DateMark · ScheduleRow tones raised / inset / flush y marcas de estado.</Blurb>
        <div className="mb-4 flex flex-wrap gap-3">
          <DateMark date="2026-03-15" className="size-16 p-2" />
          <DateMark date="2026-12-01" className="size-16 p-2" />
        </div>
        <div className="grid gap-2">
          <ScheduleRow
            date="2026-03-15"
            title="Raised + info"
            aside="Ana"
            meta="Confirmado"
            detail="16:00–22:00"
            tone="raised"
            mark="border-l-info"
          />
          <ScheduleRow
            date="2026-03-16"
            title="Inset + warning"
            aside="Luis"
            meta="Pendiente"
            detail="Sin hora fija"
            tone="inset"
            mark="border-l-warning"
          />
          <div className="rounded-card bg-card ring-1 ring-foreground/10">
            <ScheduleRow
              date="2026-03-17"
              title="Flush en lista"
              meta="Realizado"
              tone="flush"
              mark="border-l-success"
              href="/componentes"
            />
            <ScheduleRow
              date="2026-03-18"
              title="Flush siguiente"
              meta="Cancelado"
              tone="flush"
              mark="border-l-danger"
            />
          </div>
        </div>
      </Section>

      <Section id="vacios" title="Vacíos y skeleton">
        <Blurb>EmptyState · IllustratedEmpty (compact / normal) · PageSkeleton.</Blurb>
        <div className="grid gap-4 lg:grid-cols-2">
          <EmptyState
            title="EmptyState"
            description="Sin ilustración; título + descripción + acción."
            action={
              <Button type="button" variant="outline">
                Acción
              </Button>
            }
          />
          <IllustratedEmpty
            compact
            icon={<Package className="size-8" />}
            title="IllustratedEmpty compact"
            description="Versión baja para varias secciones."
            action={
              <Button type="button" variant="outline">
                Crear
              </Button>
            }
          />
          <IllustratedEmpty
            icon={<Inbox className="size-10" />}
            title="IllustratedEmpty"
            description="Versión completa."
          />
          <div className="rounded-card bg-card p-4 ring-1 ring-foreground/10">
            <p className="mb-3 text-sm font-medium">PageSkeleton</p>
            <PageSkeleton />
          </div>
        </div>
      </Section>

      <Sheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title="Sheet de muestra"
        description="Móvil: desde abajo. Escritorio: panel derecho."
        footer={
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => setSheetOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="button" className="flex-1" onClick={() => setSheetOpen(false)}>
              Confirmar
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Field label="Nota" htmlFor="sheet-note">
            <Input name="note" placeholder="Texto en el sheet" />
          </Field>
          <Callout tone="info">Contenido scrollable dentro del sheet.</Callout>
        </div>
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
