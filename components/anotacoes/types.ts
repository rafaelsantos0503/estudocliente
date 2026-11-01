export type NoteItem = {
  id: string
  title: string
  content: string
  is_pinned: boolean
  color?: string | null
  created_at: string
  updated_at: string
}

export type NoteListItem = {
  id: string
  title: string
  content_preview: string
  is_pinned: boolean
  color?: string | null
  created_at: string
  updated_at: string
}

export type NoteListResponse = {
  data: NoteListItem[]
  pagination: {
    page: number
    page_size: number
    total: number
    total_pages: number
  }
}
