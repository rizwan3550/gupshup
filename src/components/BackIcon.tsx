'use client'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useLanguage } from '@/lib/i18n/LanguageContext'

// A "back" arrow should point toward where the reader came from -- the
// right, not the left, once the whole page is reading right-to-left.
export function BackIcon({ size = 20 }: { size?: number }) {
  const { lang } = useLanguage()
  return lang === 'ur' ? <ArrowRight size={size} /> : <ArrowLeft size={size} />
}
