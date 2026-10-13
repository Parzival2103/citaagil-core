import { Libre_Caslon_Text } from 'next/font/google'

const caslonItalic = Libre_Caslon_Text({
  weight: '400',
  style: 'italic',
  subsets: ['latin'],
})

const caslonBold = Libre_Caslon_Text({
  weight: '700',
  style: 'normal',
  subsets: ['latin'],
})

export function DateMark({
  weekday,
  day,
  month,
}: {
  weekday: string
  day: string
  month: string
}) {
  return (
    <p className="m-0">
      <span
        className={`${caslonItalic.className} block text-[1.15rem] leading-tight font-normal italic`}
      >
        {weekday}
      </span>
      <span
        className={`${caslonBold.className} my-0.5 block text-[4.25rem] leading-none font-bold tracking-tight`}
      >
        {day}
      </span>
      <span
        className={`${caslonItalic.className} block text-[1.15rem] leading-tight font-normal italic`}
      >
        {month}
      </span>
    </p>
  )
}
