import { Clock3 } from 'lucide-react'
import { Card, EmptyState, PageHeader } from '@/components/ui'

export function ComingSoonPage({ title, sprint }: { title: string; sprint: string }) {
  return (
    <>
      <PageHeader title={title} />
      <Card>
        <EmptyState icon={<Clock3 size={32} strokeWidth={1.5} />} title="Yakında"
          text={`Bu modül henüz geliştirilmedi. Yol haritasında Sprint ${sprint} kapsamında planlandı.`} />
      </Card>
    </>
  )
}
