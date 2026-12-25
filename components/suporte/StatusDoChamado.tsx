import { Badge } from '@/components/ui/badge'
import { ROTULO_DO_STATUS, TOM_DO_STATUS, type StatusChamado } from '@/lib/suporte'

export default function StatusDoChamado({ status }: { status: StatusChamado }) {
  return <Badge variant={TOM_DO_STATUS[status]}>{ROTULO_DO_STATUS[status]}</Badge>
}
