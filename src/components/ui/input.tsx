import * as React from 'react'
import { Input as InputPrimitive } from '@base-ui/react/input'
import { cn } from 'cn'
import { controlClass } from './field'

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(controlClass, 'rounded-lg disabled:opacity-50', className)}
      {...props}
    />
  )
}

export { Input }
