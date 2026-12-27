'use client'

import { useState, useRef, useMemo, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Plus, Car, Bike, Truck, CircleDot, ChevronDown, Check, X } from 'lucide-react'
import { toast } from 'sonner'
import { addVehicle } from '@/app/customer/dashboard/vehicles/actions'
import { VEHICLE_CATALOG, type VehicleCategory } from '@/lib/data/vehicle-catalog'

const VEHICLE_TYPES: { id: VehicleCategory; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'car', label: 'Car', icon: Car },
  { id: 'bike', label: 'Bike', icon: Bike },
  { id: 'truck', label: 'Truck', icon: Truck },
  { id: 'other', label: 'Other', icon: CircleDot },
]

interface SearchableComboFieldProps {
  id: string
  name: string
  label: string
  placeholder: string
  options: string[]
  value: string
  onChange: (nextVal: string) => void
  disabled?: boolean
  emptyHint?: string
}

function SearchableComboField({
  id,
  name,
  label,
  placeholder,
  options,
  value,
  onChange,
  disabled = false,
  emptyHint = 'Type custom name',
}: SearchableComboFieldProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase()
    if (!q) return options
    return options.filter((opt) => opt.toLowerCase().includes(q))
  }, [options, value])

  return (
    <div className="space-y-1.5 relative" ref={containerRef}>
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          name={name}
          value={value}
          disabled={disabled}
          autoComplete="off"
          placeholder={placeholder}
          onFocus={() => {
            if (!disabled) setOpen(true)
          }}
          onChange={(e) => {
            onChange(e.target.value)
            if (!disabled) setOpen(true)
          }}
          required
          className="pr-14"
        />
        <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
          {value && !disabled && (
            <button
              type="button"
              aria-label={`Clear ${label}`}
              onClick={() => {
                onChange('')
                setOpen(true)
              }}
              className="p-1 rounded text-muted-foreground hover:text-foreground"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            aria-label={`Toggle ${label} list`}
            onClick={() => setOpen((prev) => !prev)}
            className="p-1 rounded text-muted-foreground hover:text-foreground disabled:opacity-40"
          >
            <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {open && !disabled && (
        <div className="absolute left-0 right-0 top-full mt-1 z-50 max-h-52 overflow-y-auto rounded-lg border bg-popover text-popover-foreground shadow-lg p-1">
          {filtered.length > 0 ? (
            filtered.map((opt) => {
              const selected = opt.toLowerCase() === value.trim().toLowerCase()
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    onChange(opt)
                    setOpen(false)
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-md text-sm flex items-center justify-between transition-colors ${
                    selected
                      ? 'bg-primary/10 text-primary font-medium'
                      : 'hover:bg-accent hover:text-accent-foreground'
                  }`}
                >
                  <span>{opt}</span>
                  {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              )
            })
          ) : (
            <div className="px-2.5 py-2 text-xs text-muted-foreground">
              {value.trim() ? `Using custom value: "${value.trim()}"` : emptyHint}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export function AddVehicleForm() {
  const [open, setOpen] = useState(false)
  const [vehicleType, setVehicleType] = useState<VehicleCategory>('car')
  const [make, setMake] = useState('')
  const [model, setModel] = useState('')
  const [regNo, setRegNo] = useState('')
  const [saving, setSaving] = useState(false)

  const makeOptions = useMemo(() => {
    return Object.keys(VEHICLE_CATALOG[vehicleType] || {})
  }, [vehicleType])

  const modelOptions = useMemo(() => {
    const makesMap = VEHICLE_CATALOG[vehicleType] || {}
    const matchedKey = Object.keys(makesMap).find(
      (k) => k.toLowerCase() === make.trim().toLowerCase()
    )
    return matchedKey ? makesMap[matchedKey] : []
  }, [vehicleType, make])

  const resetFields = () => {
    setVehicleType('car')
    setMake('')
    setModel('')
    setRegNo('')
  }

  async function handleAddVehicle(formData: FormData) {
    setSaving(true)
    formData.set('vehicle_type', vehicleType)
    formData.set('make', make.trim())
    formData.set('model', model.trim())
    formData.set('registration_number', regNo.trim().toUpperCase())

    const res = await addVehicle(formData)
    setSaving(false)
    if (res?.error) {
      toast.error(res.error)
      return
    }
    toast.success('Vehicle added successfully!')
    setOpen(false)
    resetFields()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) resetFields()
      }}
    >
      <DialogTrigger
        render={
          <Button>
            <Plus className="mr-2 h-4 w-4" /> Add Vehicle
          </Button>
        }
      />
      <DialogContent className="sm:max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add a new vehicle</DialogTitle>
          <DialogDescription>
            Choose your vehicle category, brand, and exact model for faster roadside support.
          </DialogDescription>
        </DialogHeader>

        <form action={handleAddVehicle} className="space-y-4 pt-2">
          <input type="hidden" name="vehicle_type" value={vehicleType} />

          {/* Step 1: Vehicle Type */}
          <div className="space-y-1.5">
            <Label>Vehicle Type</Label>
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
              {VEHICLE_TYPES.map((vt) => {
                const Icon = vt.icon
                const active = vehicleType === vt.id
                return (
                  <button
                    key={vt.id}
                    type="button"
                    onClick={() => {
                      setVehicleType(vt.id)
                      setMake('')
                      setModel('')
                    }}
                    className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1 sm:px-2 rounded-xl border text-[11px] sm:text-xs font-medium transition-all ${
                      active
                        ? 'border-primary bg-primary/10 text-primary ring-2 ring-primary/20'
                        : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900 text-muted-foreground'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{vt.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Step 2 & 3: Make (Company) -> Exact Models */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SearchableComboField
              id="make"
              name="make"
              label={
                vehicleType === 'bike'
                  ? 'Bike Company / Make'
                  : vehicleType === 'truck'
                    ? 'Truck Company / Make'
                    : 'Company / Make'
              }
              placeholder={
                vehicleType === 'bike'
                  ? 'e.g. Royal Enfield, Honda'
                  : vehicleType === 'truck'
                    ? 'e.g. Tata Motors, Ashok Leyland'
                    : 'e.g. Toyota, Maruti Suzuki'
              }
              options={makeOptions}
              value={make}
              onChange={(nextMake) => {
                setMake(nextMake)
                if (nextMake.trim().toLowerCase() !== make.trim().toLowerCase()) {
                  setModel('')
                }
              }}
            />

            <SearchableComboField
              id="model"
              name="model"
              label="Model"
              placeholder={
                !make.trim()
                  ? 'Select Company first'
                  : modelOptions.length > 0
                    ? `Search ${make.trim()} models`
                    : 'Enter exact model name'
              }
              options={modelOptions}
              value={model}
              onChange={setModel}
              disabled={!make.trim()}
              emptyHint={
                make.trim()
                  ? `No listed models match — keep typing to use your exact ${make.trim()} model`
                  : 'Select a company first'
              }
            />
          </div>

          {/* Step 4: Registration Number */}
          <div className="space-y-1.5">
            <Label htmlFor="registration_number">Registration Number</Label>
            <Input
              id="registration_number"
              name="registration_number"
              value={regNo}
              onChange={(e) => setRegNo(e.target.value.toUpperCase())}
              placeholder="e.g. MH12AB1234"
              required
              className="uppercase font-mono"
            />
          </div>

          <Button type="submit" className="w-full" disabled={saving}>
            {saving ? 'Saving Vehicle...' : 'Save Vehicle'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
