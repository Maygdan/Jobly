import { useLayoutEffect, useRef, type ComponentProps } from 'react'

type Props = ComponentProps<'textarea'>

export default function AutoGrowTextarea(props: Props) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const resize = () => {
    const element = ref.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${element.scrollHeight}px`
  }

  useLayoutEffect(resize, [props.value, props.defaultValue])
  return <textarea {...props} ref={ref} onInput={(event) => { props.onInput?.(event); resize() }}/>
}
