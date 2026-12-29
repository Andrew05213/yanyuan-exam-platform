import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
export function Filter({
  value,
  onChange,
  items,
  label,
  disabled = false,
}: {
  value: string
  onChange: (v: string) => void
  items: string[]
  label: string
  disabled?: boolean
}) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((i) => (
          <SelectItem key={i} value={i}>
            {i}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
