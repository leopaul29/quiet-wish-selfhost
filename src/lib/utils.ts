import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"
import { useEffect } from "react"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function useEscape(isOpen: boolean, onClose: () => void) {
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [isOpen, onClose])
}

// Resolves to whether the text reached the clipboard; when the browser refuses, shows it to copy by hand
export const copyText = (text: string, byHand: string) =>
  navigator.clipboard.writeText(text).then(() => true, () => { window.prompt(byHand, text); return false })

// Every link people send goes through here. LINE reads the parameter and opens the link in the phone's
// usual browser, not in its own, which does not share the saved membership. Other apps ignore it.
export const shareLink = (path: string, secret: string) =>
  `${window.location.origin}${path}?openExternalBrowser=1#${secret}`

// Links opened inside these apps get a browser of their own, with no favorites and its own storage
export const isInAppBrowser = () => /\bLine\/|FBAN|FBAV|FB_IAB|Instagram/.test(navigator.userAgent)
