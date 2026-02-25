'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import { callAIAgent, type AIAgentResponse } from '@/lib/aiAgent'
import { copyToClipboard } from '@/lib/clipboard'
import { cn } from '@/lib/utils'
import { FiFileText, FiShare2, FiMail, FiAlignLeft, FiCopy, FiCheck, FiTrash2, FiLoader, FiSend, FiClock, FiChevronRight, FiX, FiZap, FiActivity } from 'react-icons/fi'
import { HiOutlineFire, HiOutlineSparkles, HiOutlineDocumentText, HiOutlineGlobeAlt, HiOutlineMail, HiOutlineClipboardList } from 'react-icons/hi'

// --- Constants ---
const AGENT_ID = '699e745a9ff614f6db89641b'
const HISTORY_KEY = 'content_history'
const MAX_HISTORY = 20

// --- Types ---
interface BlogSection {
  heading?: string
  content?: string
}

interface SeoNotes {
  meta_description?: string
  keywords?: string
}

interface BlogData {
  title?: string
  introduction?: string
  sections?: BlogSection[]
  conclusion?: string
  seo_notes?: SeoNotes
}

interface TwitterData {
  post?: string
  character_count?: number
}

interface InstagramData {
  caption?: string
  hashtags?: string
}

interface LinkedinData {
  post?: string
}

interface SocialMediaData {
  twitter?: TwitterData
  instagram?: InstagramData
  linkedin?: LinkedinData
}

interface EmailData {
  subject_lines?: string[]
  preview_text?: string
  greeting?: string
  body?: string
  cta_text?: string
  sign_off?: string
  ps_line?: string
}

interface SummaryData {
  executive_summary?: string
  key_points?: string[]
  one_liner_takeaway?: string
  repurposing_ideas?: string[]
}

interface ContentData {
  blog?: BlogData
  social_media?: SocialMediaData
  email?: EmailData
  summary?: SummaryData
}

interface HistoryEntry {
  id: string
  topic: string
  date: string
  types: string[]
  data: ContentData
}

// --- Helpers ---
function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm leading-relaxed">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm leading-relaxed">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm leading-relaxed">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part
  )
}

function formatDate(dateStr: string): string {
  try {
    const d = new Date(dateStr)
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

function getTypeIcon(type: string) {
  switch (type) {
    case 'blog': return <FiFileText className="w-3.5 h-3.5" />
    case 'social': return <FiShare2 className="w-3.5 h-3.5" />
    case 'email': return <FiMail className="w-3.5 h-3.5" />
    case 'summary': return <FiAlignLeft className="w-3.5 h-3.5" />
    default: return null
  }
}

// --- ErrorBoundary ---
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-medium">
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// --- CopyButton ---
function CopyButton({ text, id, copiedId, onCopy, label }: { text: string; id: string; copiedId: string | null; onCopy: (text: string, id: string) => void; label?: string }) {
  const isCopied = copiedId === id
  return (
    <button onClick={() => onCopy(text, id)} className={cn("inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-200", isCopied ? "bg-green-100 text-green-700" : "bg-[hsl(30,35%,92%)] text-[hsl(20,40%,15%)] hover:bg-[hsl(30,35%,86%)]")}>
      {isCopied ? <FiCheck className="w-3.5 h-3.5" /> : <FiCopy className="w-3.5 h-3.5" />}
      {label ?? (isCopied ? 'Copied!' : 'Copy')}
    </button>
  )
}

// --- Content Type Config ---
const CONTENT_TYPES = [
  { key: 'blog', label: 'Blog Post', icon: HiOutlineDocumentText },
  { key: 'social', label: 'Social Media', icon: HiOutlineGlobeAlt },
  { key: 'email', label: 'Email Draft', icon: HiOutlineMail },
  { key: 'summary', label: 'Summary', icon: HiOutlineClipboardList },
]

const SUGGESTION_CHIPS = [
  'Product Launch',
  'Blog Series',
  'Newsletter',
  'Brand Story',
  'Feature Announcement',
  'Customer Testimonial',
]

// --- Tab Content Components ---

function BlogContent({ data, copiedId, onCopy }: { data?: BlogData; copiedId: string | null; onCopy: (text: string, id: string) => void }) {
  if (!data) return <EmptyTab label="Blog" />
  const fullBlogText = [
    data?.title ? `# ${data.title}` : '',
    data?.introduction ?? '',
    ...(Array.isArray(data?.sections) ? data.sections.map(s => `## ${s?.heading ?? ''}\n${s?.content ?? ''}`) : []),
    data?.conclusion ? `## Conclusion\n${data.conclusion}` : '',
  ].filter(Boolean).join('\n\n')

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold tracking-tight text-foreground">{data?.title ?? 'Untitled Blog Post'}</h2>
        <CopyButton text={fullBlogText} id="blog-all" copiedId={copiedId} onCopy={onCopy} label={copiedId === 'blog-all' ? 'Copied!' : 'Copy All'} />
      </div>
      {data?.introduction && (
        <div className="backdrop-blur-[16px] bg-white/75 border border-white/[0.18] rounded-xl p-6 shadow-sm">
          <p className="text-sm leading-relaxed text-foreground">{renderMarkdown(data.introduction)}</p>
        </div>
      )}
      {Array.isArray(data?.sections) && data.sections.map((section, idx) => (
        <div key={idx} className="backdrop-blur-[16px] bg-white/75 border border-white/[0.18] rounded-xl p-6 shadow-sm">
          <div className="flex items-start justify-between mb-3">
            <h3 className="text-lg font-semibold tracking-tight text-foreground">{section?.heading ?? `Section ${idx + 1}`}</h3>
            <CopyButton text={`${section?.heading ?? ''}\n${section?.content ?? ''}`} id={`blog-section-${idx}`} copiedId={copiedId} onCopy={onCopy} />
          </div>
          <div className="text-sm leading-relaxed text-foreground">{renderMarkdown(section?.content ?? '')}</div>
        </div>
      ))}
      {data?.conclusion && (
        <div className="backdrop-blur-[16px] bg-white/75 border border-white/[0.18] rounded-xl p-6 shadow-sm">
          <h3 className="text-lg font-semibold tracking-tight text-foreground mb-3">Conclusion</h3>
          <div className="text-sm leading-relaxed text-foreground">{renderMarkdown(data.conclusion)}</div>
        </div>
      )}
      {data?.seo_notes && (
        <div className="bg-[hsl(30,35%,92%)] rounded-xl p-5 border border-[hsl(30,35%,88%)]">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[hsl(20,25%,45%)] mb-3">SEO Notes</h4>
          {data.seo_notes?.meta_description && (
            <div className="mb-2">
              <span className="text-xs font-medium text-[hsl(20,25%,45%)]">Meta Description: </span>
              <span className="text-sm text-foreground">{data.seo_notes.meta_description}</span>
            </div>
          )}
          {data.seo_notes?.keywords && (
            <div>
              <span className="text-xs font-medium text-[hsl(20,25%,45%)]">Keywords: </span>
              <span className="text-sm text-foreground">{data.seo_notes.keywords}</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function SocialContent({ data, copiedId, onCopy }: { data?: SocialMediaData; copiedId: string | null; onCopy: (text: string, id: string) => void }) {
  if (!data) return <EmptyTab label="Social Media" />
  const allSocialText = [
    data?.twitter?.post ? `Twitter:\n${data.twitter.post}` : '',
    data?.instagram?.caption ? `Instagram:\n${data.instagram.caption}\n${data.instagram.hashtags ?? ''}` : '',
    data?.linkedin?.post ? `LinkedIn:\n${data.linkedin.post}` : '',
  ].filter(Boolean).join('\n\n---\n\n')

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end">
        <CopyButton text={allSocialText} id="social-all" copiedId={copiedId} onCopy={onCopy} label={copiedId === 'social-all' ? 'Copied!' : 'Copy All'} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Twitter */}
        <div className="backdrop-blur-[16px] bg-white/75 border border-white/[0.18] rounded-xl p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-lg bg-sky-100 flex items-center justify-center">
              <FiShare2 className="w-4 h-4 text-sky-600" />
            </div>
            <span className="font-semibold text-sm text-foreground">Twitter / X</span>
            {data?.twitter?.character_count != null && (
              <span className="ml-auto text-xs px-2 py-0.5 rounded-full bg-sky-100 text-sky-700 font-medium">{data.twitter.character_count} chars</span>
            )}
          </div>
          <p className="text-sm leading-relaxed text-foreground mb-4">{data?.twitter?.post ?? 'No tweet generated'}</p>
          <CopyButton text={data?.twitter?.post ?? ''} id="social-twitter" copiedId={copiedId} onCopy={onCopy} />
        </div>

        {/* Instagram */}
        <div className="backdrop-blur-[16px] bg-white/75 border border-white/[0.18] rounded-xl p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-lg bg-pink-100 flex items-center justify-center">
              <HiOutlineSparkles className="w-4 h-4 text-pink-600" />
            </div>
            <span className="font-semibold text-sm text-foreground">Instagram</span>
          </div>
          <p className="text-sm leading-relaxed text-foreground mb-3">{data?.instagram?.caption ?? 'No caption generated'}</p>
          {data?.instagram?.hashtags && (
            <p className="text-xs text-[hsl(20,25%,45%)] mb-4">{data.instagram.hashtags}</p>
          )}
          <CopyButton text={`${data?.instagram?.caption ?? ''}\n${data?.instagram?.hashtags ?? ''}`} id="social-instagram" copiedId={copiedId} onCopy={onCopy} />
        </div>

        {/* LinkedIn */}
        <div className="backdrop-blur-[16px] bg-white/75 border border-white/[0.18] rounded-xl p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center">
              <FiAlignLeft className="w-4 h-4 text-blue-700" />
            </div>
            <span className="font-semibold text-sm text-foreground">LinkedIn</span>
          </div>
          <p className="text-sm leading-relaxed text-foreground mb-4">{data?.linkedin?.post ?? 'No LinkedIn post generated'}</p>
          <CopyButton text={data?.linkedin?.post ?? ''} id="social-linkedin" copiedId={copiedId} onCopy={onCopy} />
        </div>
      </div>
    </div>
  )
}

function EmailContent({ data, copiedId, onCopy }: { data?: EmailData; copiedId: string | null; onCopy: (text: string, id: string) => void }) {
  if (!data) return <EmptyTab label="Email" />
  const fullEmailText = [
    data?.greeting ?? '',
    data?.body ?? '',
    data?.cta_text ? `[CTA: ${data.cta_text}]` : '',
    data?.sign_off ?? '',
    data?.ps_line ? `P.S. ${data.ps_line}` : '',
  ].filter(Boolean).join('\n\n')

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <CopyButton text={fullEmailText} id="email-all" copiedId={copiedId} onCopy={onCopy} label={copiedId === 'email-all' ? 'Copied!' : 'Copy All'} />
      </div>

      {/* Subject Lines */}
      {Array.isArray(data?.subject_lines) && (data.subject_lines.length ?? 0) > 0 && (
        <div className="backdrop-blur-[16px] bg-white/75 border border-white/[0.18] rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-foreground mb-3">Subject Line Options</h3>
          <div className="space-y-2">
            {data.subject_lines.map((subj, idx) => (
              <div key={idx} className="flex items-center justify-between gap-3 p-3 bg-[hsl(30,35%,92%)] rounded-lg">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[hsl(24,95%,53%)] w-5">{idx + 1}.</span>
                  <span className="text-sm text-foreground">{subj}</span>
                </div>
                <CopyButton text={subj ?? ''} id={`email-subj-${idx}`} copiedId={copiedId} onCopy={onCopy} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Preview Text */}
      {data?.preview_text && (
        <div className="text-sm italic text-[hsl(20,25%,45%)] px-1">{data.preview_text}</div>
      )}

      {/* Email Preview */}
      <div className="backdrop-blur-[16px] bg-white/75 border border-white/[0.18] rounded-xl overflow-hidden shadow-sm">
        <div className="bg-[hsl(30,35%,92%)] px-5 py-3 border-b border-[hsl(30,35%,88%)]">
          <span className="text-xs font-semibold uppercase tracking-wider text-[hsl(20,25%,45%)]">Email Preview</span>
        </div>
        <div className="p-6 space-y-4">
          {data?.greeting && <p className="text-sm font-medium text-foreground">{data.greeting}</p>}
          {data?.body && <div className="text-sm leading-relaxed text-foreground">{renderMarkdown(data.body)}</div>}
          {data?.cta_text && (
            <div className="pt-2">
              <span className="inline-block px-6 py-2.5 bg-[hsl(24,95%,53%)] text-white rounded-xl text-sm font-medium">{data.cta_text}</span>
            </div>
          )}
          {data?.sign_off && <p className="text-sm text-foreground pt-2">{data.sign_off}</p>}
          {data?.ps_line && <p className="text-xs italic text-[hsl(20,25%,45%)] pt-2">P.S. {data.ps_line}</p>}
        </div>
      </div>
    </div>
  )
}

function SummaryContent({ data, copiedId, onCopy }: { data?: SummaryData; copiedId: string | null; onCopy: (text: string, id: string) => void }) {
  if (!data) return <EmptyTab label="Summary" />
  const fullSummaryText = [
    data?.executive_summary ? `Executive Summary:\n${data.executive_summary}` : '',
    Array.isArray(data?.key_points) ? `Key Points:\n${data.key_points.map((p, i) => `${i + 1}. ${p}`).join('\n')}` : '',
    data?.one_liner_takeaway ? `Takeaway: ${data.one_liner_takeaway}` : '',
    Array.isArray(data?.repurposing_ideas) ? `Repurposing Ideas:\n${data.repurposing_ideas.map((r, i) => `${i + 1}. ${r}`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n')

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <CopyButton text={fullSummaryText} id="summary-all" copiedId={copiedId} onCopy={onCopy} label={copiedId === 'summary-all' ? 'Copied!' : 'Copy All'} />
      </div>

      {/* Executive Summary */}
      {data?.executive_summary && (
        <div className="backdrop-blur-[16px] bg-white/75 border border-white/[0.18] rounded-xl p-6 shadow-sm">
          <div className="flex items-start justify-between mb-3">
            <h3 className="text-sm font-semibold text-foreground">Executive Summary</h3>
            <CopyButton text={data.executive_summary} id="summary-exec" copiedId={copiedId} onCopy={onCopy} />
          </div>
          <div className="text-sm leading-relaxed text-foreground">{renderMarkdown(data.executive_summary)}</div>
        </div>
      )}

      {/* Key Points */}
      {Array.isArray(data?.key_points) && (data.key_points.length ?? 0) > 0 && (
        <div className="backdrop-blur-[16px] bg-white/75 border border-white/[0.18] rounded-xl p-6 shadow-sm">
          <h3 className="text-sm font-semibold text-foreground mb-3">Key Points</h3>
          <ul className="space-y-2">
            {data.key_points.map((point, idx) => (
              <li key={idx} className="flex items-start gap-3 text-sm leading-relaxed text-foreground">
                <span className="flex-shrink-0 w-5 h-5 rounded-full bg-[hsl(24,95%,53%)] text-white flex items-center justify-center text-xs font-semibold mt-0.5">{idx + 1}</span>
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* One-liner Takeaway */}
      {data?.one_liner_takeaway && (
        <div className="bg-gradient-to-r from-[hsl(24,95%,53%)] to-[hsl(12,80%,50%)] rounded-xl p-5 shadow-md">
          <div className="flex items-start justify-between">
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-white/80 mb-2">Key Takeaway</h4>
              <p className="text-white font-semibold text-base leading-relaxed">{data.one_liner_takeaway}</p>
            </div>
            <button onClick={() => onCopy(data.one_liner_takeaway ?? '', 'summary-takeaway')} className={cn("flex-shrink-0 ml-3 p-2 rounded-lg transition-all", copiedId === 'summary-takeaway' ? "bg-white/30 text-white" : "bg-white/20 text-white/80 hover:bg-white/30 hover:text-white")}>
              {copiedId === 'summary-takeaway' ? <FiCheck className="w-4 h-4" /> : <FiCopy className="w-4 h-4" />}
            </button>
          </div>
        </div>
      )}

      {/* Repurposing Ideas */}
      {Array.isArray(data?.repurposing_ideas) && (data.repurposing_ideas.length ?? 0) > 0 && (
        <div className="backdrop-blur-[16px] bg-white/75 border border-white/[0.18] rounded-xl p-6 shadow-sm">
          <h3 className="text-sm font-semibold text-foreground mb-3">Repurposing Ideas</h3>
          <ol className="space-y-2">
            {data.repurposing_ideas.map((idea, idx) => (
              <li key={idx} className="flex items-start gap-3 text-sm leading-relaxed text-foreground">
                <span className="flex-shrink-0 w-5 h-5 rounded-full bg-[hsl(30,35%,92%)] text-[hsl(20,40%,15%)] flex items-center justify-center text-xs font-semibold mt-0.5">{idx + 1}</span>
                <span>{idea}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}

function EmptyTab({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-12 h-12 rounded-xl bg-[hsl(30,35%,92%)] flex items-center justify-center mb-4">
        <FiAlignLeft className="w-5 h-5 text-[hsl(20,25%,45%)]" />
      </div>
      <p className="text-sm text-[hsl(20,25%,45%)]">No {label} content generated yet</p>
    </div>
  )
}

function LoadingState() {
  return (
    <div className="space-y-5 py-4">
      <div className="flex items-center justify-center gap-3 mb-6">
        <FiLoader className="w-5 h-5 text-[hsl(24,95%,53%)] animate-spin" />
        <span className="text-sm font-medium text-[hsl(20,25%,45%)]">Generating your content...</span>
      </div>
      {[1, 2, 3].map((i) => (
        <div key={i} className="backdrop-blur-[16px] bg-white/75 border border-white/[0.18] rounded-xl p-6 shadow-sm animate-pulse">
          <div className="h-5 bg-[hsl(30,30%,90%)] rounded-lg w-1/3 mb-4" />
          <div className="space-y-2">
            <div className="h-3 bg-[hsl(30,30%,90%)] rounded w-full" />
            <div className="h-3 bg-[hsl(30,30%,90%)] rounded w-5/6" />
            <div className="h-3 bg-[hsl(30,30%,90%)] rounded w-4/6" />
          </div>
        </div>
      ))}
    </div>
  )
}

function EmptyState({ onChipClick }: { onChipClick: (chip: string) => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[hsl(24,95%,53%)] to-[hsl(12,80%,50%)] flex items-center justify-center mb-6 shadow-lg shadow-orange-200">
        <HiOutlineSparkles className="w-8 h-8 text-white" />
      </div>
      <h3 className="text-lg font-semibold tracking-tight text-foreground mb-2">Ready to create</h3>
      <p className="text-sm text-[hsl(20,25%,45%)] mb-6 max-w-md">Enter a topic and select content types to get started. Our AI will generate tailored content across all your selected channels.</p>
      <div className="flex flex-wrap gap-2 justify-center max-w-lg">
        {SUGGESTION_CHIPS.map((chip) => (
          <button key={chip} onClick={() => onChipClick(chip)} className="px-4 py-2 rounded-xl text-sm font-medium bg-[hsl(30,35%,92%)] text-[hsl(20,40%,15%)] hover:bg-[hsl(24,95%,53%)] hover:text-white transition-all duration-200 border border-[hsl(30,35%,88%)] hover:border-[hsl(24,95%,53%)]">
            {chip}
          </button>
        ))}
      </div>
    </div>
  )
}

// --- Sample Data ---
const SAMPLE_DATA: ContentData = {
  blog: {
    title: 'Launching Our New Summer Collection: Sun-Kissed Styles for Every Occasion',
    introduction: 'Summer is here, and so is our most vibrant collection yet. From breezy linen sets to statement accessories, we have curated pieces that seamlessly transition from beach days to evening soirees. Here is everything you need to know about making this your most stylish summer yet.',
    sections: [
      { heading: 'Curated for Comfort', content: 'Every piece in our summer collection prioritizes **breathable fabrics** and relaxed silhouettes. We have selected premium cotton, organic linen, and sustainable bamboo blends that keep you cool while looking effortlessly chic. Our design team spent months testing fits and fabrics in real summer conditions.' },
      { heading: 'Colors That Pop', content: 'This season, we are embracing a palette inspired by **Mediterranean sunsets** - warm terracotta, ocean teal, and soft coral. These versatile hues pair beautifully together and complement every skin tone. Mix and match to create your perfect summer wardrobe.' },
      { heading: 'Sustainable Fashion Forward', content: 'Sustainability is not just a trend for us - it is a commitment. **100% of our packaging** is recyclable, and 80% of materials are sourced from certified sustainable suppliers. Every purchase plants a tree through our partnership with One Tree Planted.' },
    ],
    conclusion: 'Our summer collection is more than just clothing - it is a celebration of the season. Whether you are planning a tropical getaway or enjoying backyard barbecues, these pieces will keep you looking and feeling your best. Shop the collection starting June 1st and enjoy free shipping on orders over $75.',
    seo_notes: { meta_description: 'Discover our new summer collection featuring sustainable, comfortable styles perfect for every occasion. Free shipping on orders over $75.', keywords: 'summer collection, sustainable fashion, linen clothing, beach wear, summer style 2025' },
  },
  social_media: {
    twitter: { post: 'Summer just got a whole lot more stylish. Our new collection drops June 1st - sustainable fabrics, sun-kissed colors, and fits that actually feel as good as they look. Early access starts tomorrow for subscribers. #SummerStyle #NewCollection', character_count: 248 },
    instagram: { caption: 'Sun-kissed and sustainably made.\n\nOur Summer 2025 Collection is everything you have been waiting for - breathable linens, Mediterranean-inspired palettes, and silhouettes that move with you.\n\nFrom beach to bar, morning to moonlight - these pieces do it all.\n\nMark your calendars: June 1st.\nSign up for early access (link in bio).', hashtags: '#SummerCollection #SustainableFashion #NewArrivals #SummerStyle #LinenLove #MediterraneanVibes #ConsciousClothing #FashionForward' },
    linkedin: { post: 'Excited to announce the launch of our Summer 2025 Collection!\n\nThis season, we pushed the boundaries of sustainable fashion without compromising on style. Key highlights:\n\n- 80% sustainable materials sourced from certified suppliers\n- 100% recyclable packaging\n- Partnership with One Tree Planted (1 tree per purchase)\n- Designed for versatility: office-appropriate pieces that transition to weekend wear\n\nOur team spent 6 months developing fabrics that are both eco-friendly and luxuriously comfortable. The result? A collection that proves sustainability and style go hand in hand.\n\nShop starting June 1st. What sustainable fashion practices matter most to you?' },
  },
  email: {
    subject_lines: ['Your Summer Wardrobe Upgrade is Here', 'First Look: Sun-Kissed Styles Dropping June 1st', 'Sustainable + Stylish: Meet Our New Collection'],
    preview_text: 'Breathable fabrics, Mediterranean colors, and guilt-free fashion.',
    greeting: 'Hey there, sunshine!',
    body: 'We have been counting down to this moment, and it is finally here.\n\nOur **Summer 2025 Collection** brings together everything you love - **sustainable materials, effortless style, and versatile pieces** that take you from morning coffee to evening cocktails.\n\nHere is what makes this collection special:\n- Premium linen and organic cotton blends\n- Mediterranean-inspired color palette\n- Every purchase plants a tree\n- Free shipping on orders over $75\n\nAs a valued subscriber, you get **early access** starting tomorrow. Do not wait - our bestsellers sold out in 48 hours last season.',
    cta_text: 'Shop the Collection',
    sign_off: 'Stay cool and stylish,\nThe Style Team',
    ps_line: 'Share your summer looks with #MySummerStyle for a chance to be featured on our page!',
  },
  summary: {
    executive_summary: 'We are launching our Summer 2025 Collection on June 1st, featuring sustainable, comfortable clothing inspired by Mediterranean aesthetics. The collection emphasizes eco-friendly materials (80% certified sustainable), recyclable packaging, and versatile designs suitable for multiple occasions. Key marketing angles include sustainability commitment, comfort-first design, and vibrant seasonal colors.',
    key_points: ['Collection launches June 1st with early access for email subscribers', 'Sustainability focus: 80% certified sustainable materials, 100% recyclable packaging', 'Mediterranean color palette: terracotta, ocean teal, soft coral', 'One Tree Planted partnership - every purchase plants a tree', 'Free shipping threshold at $75 to drive order value'],
    one_liner_takeaway: 'A summer collection that proves you do not have to choose between looking good and doing good.',
    repurposing_ideas: ['Behind-the-scenes video of fabric sourcing and sustainable manufacturing process', 'Influencer unboxing series featuring styling tips for different occasions', 'Interactive style quiz that recommends collection pieces based on summer plans', 'User-generated content campaign with branded hashtag contest'],
  },
}

// --- Main Page ---
export default function Page() {
  // --- State ---
  const [brief, setBrief] = useState('')
  const [brandNotes, setBrandNotes] = useState('')
  const [selectedTypes, setSelectedTypes] = useState<Set<string>>(new Set(['blog', 'social', 'email', 'summary']))
  const [activeTab, setActiveTab] = useState('blog')
  const [isLoading, setIsLoading] = useState(false)
  const [contentData, setContentData] = useState<ContentData | null>(null)
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [showSample, setShowSample] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [sidebarHoverId, setSidebarHoverId] = useState<string | null>(null)
  const [mounted, setMounted] = useState(false)

  // --- Effects ---
  useEffect(() => {
    setMounted(true)
    try {
      const saved = localStorage.getItem(HISTORY_KEY)
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed)) setHistory(parsed)
      }
    } catch {}
  }, [])

  const displayData = showSample ? SAMPLE_DATA : contentData

  // --- Handlers ---
  const toggleType = useCallback((key: string) => {
    setSelectedTypes(prev => {
      const next = new Set(prev)
      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
  }, [])

  const handleCopy = useCallback(async (text: string, id: string) => {
    await copyToClipboard(text)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2000)
  }, [])

  const saveToHistory = useCallback((topic: string, types: string[], data: ContentData) => {
    const entry: HistoryEntry = {
      id: Date.now().toString(),
      topic: topic.substring(0, 80),
      date: new Date().toISOString(),
      types,
      data,
    }
    setHistory(prev => {
      const updated = [entry, ...prev].slice(0, MAX_HISTORY)
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(updated)) } catch {}
      return updated
    })
  }, [])

  const deleteFromHistory = useCallback((id: string) => {
    setHistory(prev => {
      const updated = prev.filter(h => h.id !== id)
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(updated)) } catch {}
      return updated
    })
  }, [])

  const loadFromHistory = useCallback((entry: HistoryEntry) => {
    setContentData(entry.data)
    setBrief(entry.topic)
    setSelectedTypes(new Set(entry.types))
    if (entry.types.length > 0) {
      setActiveTab(entry.types[0])
    }
    setShowSample(false)
  }, [])

  const handleGenerate = useCallback(async () => {
    if (!brief.trim() || selectedTypes.size === 0) return
    setIsLoading(true)
    setContentData(null)
    setErrorMsg(null)
    setShowSample(false)
    setActiveAgentId(AGENT_ID)

    const typesArray = Array.from(selectedTypes)
    const message = `Content Brief: ${brief.trim()}\n${brandNotes.trim() ? `Brand Voice Notes: ${brandNotes.trim()}\n` : ''}Generate the following content types: ${typesArray.join(', ')}`

    try {
      const result = await callAIAgent(message, AGENT_ID)
      if (result.success) {
        let data = result?.response?.result
        if (typeof data === 'string') {
          try { data = JSON.parse(data) } catch {}
        }
        if (typeof data === 'string') {
          try { data = JSON.parse(data) } catch {}
        }
        setContentData(data as ContentData)
        setActiveTab(typesArray[0])
        saveToHistory(brief.trim(), typesArray, data as ContentData)
      } else {
        setErrorMsg(result?.error ?? result?.response?.message ?? 'An error occurred while generating content. Please try again.')
      }
    } catch (err) {
      setErrorMsg('Network error. Please check your connection and try again.')
    }

    setIsLoading(false)
    setActiveAgentId(null)
  }, [brief, brandNotes, selectedTypes, saveToHistory])

  const handleChipClick = useCallback((chip: string) => {
    setBrief(`Create content for a ${chip.toLowerCase()} campaign`)
  }, [])

  // --- Available tabs based on selection ---
  const activeTabs = CONTENT_TYPES.filter(t => selectedTypes.has(t.key))

  // --- Render ---
  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-gradient-to-br from-[hsl(30,50%,97%)] via-[hsl(20,45%,95%)] to-[hsl(40,40%,96%)] text-foreground font-sans flex">
        {/* Sidebar */}
        <aside className="w-[280px] min-w-[280px] bg-[hsl(30,38%,95%)] border-r border-[hsl(30,35%,88%)] flex flex-col h-screen sticky top-0">
          {/* App Header */}
          <div className="p-6 border-b border-[hsl(30,35%,88%)]">
            <div className="flex items-center gap-3 mb-1">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[hsl(24,95%,53%)] to-[hsl(12,80%,50%)] flex items-center justify-center shadow-md shadow-orange-200">
                <HiOutlineFire className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-foreground">Content Studio</h1>
                <p className="text-xs text-[hsl(20,25%,45%)]">for Roopak Maskare</p>
              </div>
            </div>
          </div>

          {/* Sample Data Toggle */}
          <div className="px-6 py-3 border-b border-[hsl(30,35%,88%)]">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-xs font-medium text-[hsl(20,25%,45%)]">Sample Data</span>
              <div className="relative">
                <input type="checkbox" checked={showSample} onChange={(e) => setShowSample(e.target.checked)} className="sr-only" />
                <div className={cn("w-9 h-5 rounded-full transition-colors duration-200", showSample ? "bg-[hsl(24,95%,53%)]" : "bg-[hsl(30,30%,80%)]")} onClick={() => setShowSample(p => !p)}>
                  <div className={cn("absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform duration-200", showSample ? "translate-x-4" : "translate-x-0")} />
                </div>
              </div>
            </label>
          </div>

          {/* History List */}
          <div className="flex-1 overflow-y-auto">
            <div className="px-4 py-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[hsl(20,25%,45%)] px-2 mb-2">History</h2>
              {mounted && history.length === 0 && (
                <div className="px-2 py-8 text-center">
                  <FiClock className="w-5 h-5 text-[hsl(30,30%,80%)] mx-auto mb-2" />
                  <p className="text-xs text-[hsl(20,25%,45%)]">No content generated yet</p>
                </div>
              )}
              <div className="space-y-1">
                {mounted && history.map((entry) => (
                  <div key={entry.id} className="group relative" onMouseEnter={() => setSidebarHoverId(entry.id)} onMouseLeave={() => setSidebarHoverId(null)}>
                    <button onClick={() => loadFromHistory(entry)} className="w-full text-left px-3 py-3 rounded-xl hover:bg-white/60 transition-all duration-150">
                      <p className="text-sm font-medium text-foreground truncate pr-6">{entry.topic}</p>
                      <div className="flex items-center gap-2 mt-1.5">
                        <span className="text-xs text-[hsl(20,25%,45%)]">{formatDate(entry.date)}</span>
                        <div className="flex items-center gap-1 ml-auto">
                          {Array.isArray(entry.types) && entry.types.map(t => (
                            <span key={t} className="text-[hsl(20,25%,45%)]">{getTypeIcon(t)}</span>
                          ))}
                        </div>
                      </div>
                    </button>
                    {sidebarHoverId === entry.id && (
                      <button onClick={(e) => { e.stopPropagation(); deleteFromHistory(entry.id) }} className="absolute top-2 right-2 p-1.5 rounded-lg bg-red-50 text-red-500 hover:bg-red-100 transition-colors opacity-0 group-hover:opacity-100">
                        <FiTrash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Agent Info */}
          <div className="p-4 border-t border-[hsl(30,35%,88%)]">
            <div className="bg-white/60 backdrop-blur-[16px] rounded-xl p-3 border border-white/[0.18]">
              <div className="flex items-center gap-2 mb-1">
                <div className={cn("w-2 h-2 rounded-full", activeAgentId ? "bg-green-500 animate-pulse" : "bg-[hsl(30,30%,80%)]")} />
                <span className="text-xs font-semibold text-foreground">Content Coordinator</span>
              </div>
              <p className="text-[10px] text-[hsl(20,25%,45%)] leading-snug">Manager agent routing to Blog Writer, Social Media Strategist, Email Composer, and Content Summarizer.</p>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 flex flex-col h-screen overflow-hidden">
          {/* Input Section */}
          <div className="p-8 border-b border-[hsl(30,35%,88%)] bg-white/40 backdrop-blur-[8px]">
            <div className="max-w-4xl mx-auto">
              <div className="mb-5">
                <h2 className="text-2xl font-bold tracking-tight text-foreground mb-1">Create Content</h2>
                <p className="text-sm text-[hsl(20,25%,45%)]">Describe your content topic and let AI generate multi-channel content for you.</p>
              </div>

              {/* Brief Textarea */}
              <div className="mb-4">
                <textarea
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                  placeholder="Describe your content topic or brief... e.g., 'New summer collection launch for my e-commerce store'"
                  rows={3}
                  className="w-full px-4 py-3 rounded-xl border border-[hsl(30,35%,88%)] bg-white/75 backdrop-blur-[16px] text-sm text-foreground placeholder:text-[hsl(20,25%,45%)] focus:outline-none focus:ring-2 focus:ring-[hsl(24,95%,53%)] focus:border-transparent resize-none leading-relaxed"
                />
              </div>

              {/* Brand Voice */}
              <div className="mb-5">
                <textarea
                  value={brandNotes}
                  onChange={(e) => setBrandNotes(e.target.value)}
                  placeholder="Add brand voice notes or specific instructions (optional)"
                  rows={2}
                  className="w-full px-4 py-3 rounded-xl border border-[hsl(30,35%,88%)] bg-white/75 backdrop-blur-[16px] text-sm text-foreground placeholder:text-[hsl(20,25%,45%)] focus:outline-none focus:ring-2 focus:ring-[hsl(24,95%,53%)] focus:border-transparent resize-none leading-relaxed"
                />
              </div>

              {/* Content Type Selector + Generate Button */}
              <div className="flex flex-wrap items-center gap-3">
                {CONTENT_TYPES.map((type) => {
                  const isSelected = selectedTypes.has(type.key)
                  const Icon = type.icon
                  return (
                    <button
                      key={type.key}
                      onClick={() => toggleType(type.key)}
                      className={cn("inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 border", isSelected ? "bg-[hsl(24,95%,53%)] text-white border-[hsl(24,95%,53%)] shadow-sm shadow-orange-200" : "bg-[hsl(30,35%,92%)] text-[hsl(20,40%,15%)] border-[hsl(30,35%,88%)] hover:bg-[hsl(30,35%,86%)]")}
                    >
                      <Icon className="w-4 h-4" />
                      {type.label}
                    </button>
                  )
                })}
                <div className="flex-1" />
                <button
                  onClick={handleGenerate}
                  disabled={isLoading || !brief.trim() || selectedTypes.size === 0}
                  className={cn("inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold transition-all duration-200", isLoading || !brief.trim() || selectedTypes.size === 0 ? "bg-[hsl(30,30%,80%)] text-[hsl(20,25%,45%)] cursor-not-allowed" : "bg-[hsl(24,95%,53%)] hover:bg-[hsl(24,95%,48%)] text-white shadow-md shadow-orange-200 hover:shadow-lg hover:shadow-orange-300")}
                >
                  {isLoading ? (
                    <>
                      <FiLoader className="w-4 h-4 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <FiSend className="w-4 h-4" />
                      Generate Content
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Output Section */}
          <div className="flex-1 overflow-y-auto">
            <div className="max-w-4xl mx-auto px-8 py-6">
              {/* Error Message */}
              {errorMsg && (
                <div className="mb-4 p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3">
                  <FiX className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-red-800">Generation failed</p>
                    <p className="text-xs text-red-600 mt-1">{errorMsg}</p>
                  </div>
                  <button onClick={() => setErrorMsg(null)} className="ml-auto p-1 rounded-lg hover:bg-red-100 text-red-400">
                    <FiX className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Loading */}
              {isLoading && <LoadingState />}

              {/* Content Output */}
              {!isLoading && displayData && (
                <>
                  {/* Tab Bar */}
                  <div className="flex items-center gap-1 border-b border-[hsl(30,35%,88%)] mb-6">
                    {activeTabs.map((tab) => {
                      const Icon = tab.icon
                      const isActive = activeTab === tab.key
                      return (
                        <button
                          key={tab.key}
                          onClick={() => setActiveTab(tab.key)}
                          className={cn("inline-flex items-center gap-2 px-4 py-3 text-sm font-medium transition-all duration-200 border-b-2 -mb-px", isActive ? "border-[hsl(24,95%,53%)] text-[hsl(24,95%,53%)]" : "border-transparent text-[hsl(20,25%,45%)] hover:text-foreground hover:border-[hsl(30,35%,88%)]")}
                        >
                          <Icon className="w-4 h-4" />
                          {tab.label}
                        </button>
                      )
                    })}
                  </div>

                  {/* Tab Content */}
                  {activeTab === 'blog' && selectedTypes.has('blog') && (
                    <BlogContent data={displayData?.blog} copiedId={copiedId} onCopy={handleCopy} />
                  )}
                  {activeTab === 'social' && selectedTypes.has('social') && (
                    <SocialContent data={displayData?.social_media} copiedId={copiedId} onCopy={handleCopy} />
                  )}
                  {activeTab === 'email' && selectedTypes.has('email') && (
                    <EmailContent data={displayData?.email} copiedId={copiedId} onCopy={handleCopy} />
                  )}
                  {activeTab === 'summary' && selectedTypes.has('summary') && (
                    <SummaryContent data={displayData?.summary} copiedId={copiedId} onCopy={handleCopy} />
                  )}
                </>
              )}

              {/* Empty State */}
              {!isLoading && !displayData && !errorMsg && (
                <EmptyState onChipClick={handleChipClick} />
              )}
            </div>
          </div>
        </main>
      </div>
    </ErrorBoundary>
  )
}
