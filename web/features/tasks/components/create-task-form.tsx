'use client'

import React, { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Info } from 'lucide-react'
import { toast } from 'sonner'
import { ApiError } from '@/lib/api-client'
import { convertPesosToCentavos } from '@/lib/currency'
import { useAuth } from '@/providers/auth-provider'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useCreateTask, useTaskCategories } from '../hooks/use-tasks'
import type {
  CreateTaskPayload,
  PabiliFundingMethod,
  TaskAddressInput,
  TaskPaymentMethod,
} from '../types/task.types'
import TaskLocationSection, {
  createDefaultTaskLocationState,
  type TaskLocationFormState,
  type TaskLocationInvalidField,
} from './task-location-section'

type InvalidField =
  | 'category'
  | 'title'
  | 'description'
  | 'budget'
  | 'itemBudget'
  | 'pickup-city'
  | 'pickup-barangay'
  | 'pickup-latitude'
  | 'pickup-longitude'
  | 'dropoff-city'
  | 'dropoff-barangay'
  | 'dropoff-latitude'
  | 'dropoff-longitude'

const MINIMUM_FEE_PESOS = 35

interface CategoryPlaceholders {
  title: string
  description: string
}

const DEFAULT_TASK_PLACEHOLDERS: CategoryPlaceholders = {
  title: 'e.g. Pabili ng gamot sa Pharmacy',
  description: 'Share clear details, items needed, or special notes...',
}

const CATEGORY_PLACEHOLDERS: Record<string, CategoryPlaceholders> = {
  PABILI: {
    title: 'e.g. Pabili ng gamot sa Pharmacy',
    description:
      'List the exact items, brands, quantities, store preference, and max budget...',
  },
  PAKYAW: {
    title: 'e.g. Linis ng bakuran',
    description:
      'Describe the area size, tools provided (if any), and expected output...',
  },
  LIPAT_GAMIT: {
    title: 'e.g. Buhat ng ref at sofa papuntang 2nd floor',
    description:
      'Mention the items to move, stairs/elevator access, and pickup/dropoff notes...',
  },
  KUMPUNI: {
    title: 'e.g. Pakumpuni ng sirang tubo sa lababo',
    description:
      'Describe the repair needed, whether parts/tools are on-site, and any photos or notes...',
  },
  KATUWANG: {
    title: 'e.g. Katuwang mag-ayos ng upuan at tent para sa birthday',
    description:
      'Share the schedule, hours needed, dress code (if any), and tasks to assist with...',
  },
  OTHER: {
    title: 'e.g. Paki-bantay muna ng sari-sari store ng 2 oras',
    description:
      'Share clear details about the errand, timing, and any special instructions...',
  },
}

const PABILI_FUNDING_DETAILS: Record<
  PabiliFundingMethod,
  {
    label: string
    description: string
  }
> = {
  WORKER_ABONO: {
    label: 'Worker Abono',
    description:
      'The worker pays for the items upfront (capped at ₱1,500.00). You reimburse the exact receipt total plus the service fee at handoff.',
  },
  MERCHANT_DIRECT_QR: {
    label: 'Direct Merchant QR',
    description:
      'At checkout, Worker sends the store’s GCash, Maya, or QRPh code in chat so you pay the merchant directly.',
  },
}

const PAYMENT_OPTIONS: Array<{
  value: TaskPaymentMethod
  label: string
  description: string
}> = [
    {
      value: 'DIRECT_QR',
      label: 'Direct QR',
      description: 'Scan QR Code and pay',
    },
    {
      value: 'COD',
      label: 'Cash on Delivery (COD)',
      description: 'Pay cash upon delivery',
    },
    {
      value: 'IN_APP_WALLET',
      label: 'Payment Center/E-Wallet',
      description: 'Pay via preferred merchant',
    },
  ]

function extractLocationInvalidField(
  invalidField: InvalidField | null,
  fieldPrefix: 'pickup' | 'dropoff',
): TaskLocationInvalidField | null {
  const prefix = `${fieldPrefix}-`
  if (!invalidField || !invalidField.startsWith(prefix)) return null
  return invalidField.slice(prefix.length) as TaskLocationInvalidField
}

export default function CreateTaskForm() {
  const router = useRouter()
  const { currentUser, refreshCurrentUser } = useAuth()
  const categoriesQuery = useTaskCategories()
  const createTaskMutation = useCreateTask()

  const savedAddresses = useMemo(
    () => currentUser?.addresses ?? [],
    [currentUser?.addresses],
  )
  const defaultSavedAddress =
    savedAddresses.find((address) => address.isDefault) ?? savedAddresses[0]
  const profileLocationQuery = defaultSavedAddress
    ? [
      defaultSavedAddress.barangay,
      defaultSavedAddress.city,
      defaultSavedAddress.province,
    ]
      .filter(Boolean)
      .join(', ')
    : [currentUser?.primaryBarangay, currentUser?.primaryCity]
      .filter(Boolean)
      .join(', ')
  const profileCityFallbackQuery = defaultSavedAddress
    ? [defaultSavedAddress.city, defaultSavedAddress.province]
      .filter(Boolean)
      .join(', ')
    : (currentUser?.primaryCity ?? '')
  const defaultAddressId = defaultSavedAddress?.id ?? ''

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [budgetPesos, setBudgetPesos] = useState('35')
  const [itemBudgetPesos, setItemBudgetPesos] = useState('')
  const [pabiliFundingMethod, setPabiliFundingMethod] =
    useState<PabiliFundingMethod>('WORKER_ABONO')
  const [paymentMethod, setPaymentMethod] =
    useState<TaskPaymentMethod>('DIRECT_QR')
  const [expiresInMinutes, setExpiresInMinutes] = useState('60')

  const [includeOptionalDropoff, setIncludeOptionalDropoff] = useState(false)
  const [pickupLocation, setPickupLocation] = useState<TaskLocationFormState>(
    () => createDefaultTaskLocationState(defaultAddressId, false),
  )
  const [dropoffLocation, setDropoffLocation] = useState<TaskLocationFormState>(
    () =>
      createDefaultTaskLocationState(
        defaultAddressId,
        savedAddresses.length > 0,
      ),
  )
  const [invalidField, setInvalidField] = useState<InvalidField | null>(null)

  function clearInvalidField(field: InvalidField) {
    setInvalidField((current) => (current === field ? null : current))
  }

  function reportFieldError(
    field: InvalidField,
    elementId: string,
    message: string,
  ) {
    setInvalidField(field)
    toast.error(message)
    const element = document.getElementById(elementId)
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' })
      element.focus()
    }
  }

  function validateAndBuildLocationPayload(
    locationState: TaskLocationFormState,
    fieldPrefix: 'pickup' | 'dropoff',
    locationName: string,
  ): { addressId?: string; address?: TaskAddressInput } | null {
    if (locationState.useSavedAddress && locationState.selectedAddressId) {
      return { addressId: locationState.selectedAddressId }
    }

    const parsedLatitude = Number(locationState.latitude)
    const parsedLongitude = Number(locationState.longitude)

    if (!locationState.cityName) {
      reportFieldError(
        `${fieldPrefix}-city`,
        `${fieldPrefix}-city-select`,
        `Please select a city/municipality for ${locationName}.`,
      )
      return null
    }

    if (!locationState.barangayName) {
      reportFieldError(
        `${fieldPrefix}-barangay`,
        `${fieldPrefix}-barangay-select`,
        `Please select a barangay for ${locationName}.`,
      )
      return null
    }

    if (
      !locationState.latitude.trim() ||
      Number.isNaN(parsedLatitude) ||
      parsedLatitude < -90 ||
      parsedLatitude > 90
    ) {
      reportFieldError(
        `${fieldPrefix}-latitude`,
        `${fieldPrefix}-latitude-input`,
        `Please enter a valid latitude between -90 and 90 for ${locationName}.`,
      )
      return null
    }

    if (
      !locationState.longitude.trim() ||
      Number.isNaN(parsedLongitude) ||
      parsedLongitude < -180 ||
      parsedLongitude > 180
    ) {
      reportFieldError(
        `${fieldPrefix}-longitude`,
        `${fieldPrefix}-longitude-input`,
        `Please enter a valid longitude between -180 and 180 for ${locationName}.`,
      )
      return null
    }

    return {
      address: {
        ...(locationState.label.trim()
          ? { label: locationState.label.trim() }
          : {}),
        barangay: locationState.barangayName,
        city: locationState.cityName,
        ...(locationState.provinceName
          ? { province: locationState.provinceName }
          : {}),
        ...(locationState.street.trim()
          ? { street: locationState.street.trim() }
          : {}),
        ...(locationState.landmark.trim()
          ? { landmark: locationState.landmark.trim() }
          : {}),
        ...(locationState.saveToFavorites
          ? {
              saveToFavorites: true,
              type: fieldPrefix === 'pickup' ? 'STORE' : 'OTHER',
            }
          : {}),
        latitude: parsedLatitude,
        longitude: parsedLongitude,
      },
    }
  }

  const categoryPlaceholder = categoriesQuery.isLoading ? 'Loading categories...' : 'Select a category'
  const selectedFundingDetails = PABILI_FUNDING_DETAILS[pabiliFundingMethod]
  const selectedCategory = categoriesQuery.data?.find(category => category.id === categoryId)
  const categorySlug = selectedCategory?.slug.toUpperCase() ?? ''
  const taskPlaceholders = (categorySlug ? CATEGORY_PLACEHOLDERS[categorySlug] : undefined) ?? DEFAULT_TASK_PLACEHOLDERS
  const isPabiliCategory = Boolean(categorySlug === 'PABILI' || selectedCategory?.label.toUpperCase().includes('PABILI'))
  const isOptionalDropoffCategory = categorySlug === 'LIPAT_GAMIT' || categorySlug === 'OTHER'
  const hasTwoLocations = isPabiliCategory || (isOptionalDropoffCategory && includeOptionalDropoff)
  const shouldShowPickupSection = isPabiliCategory || isOptionalDropoffCategory
  const shouldShowDropoffSection = !isOptionalDropoffCategory || includeOptionalDropoff

  function handleCategoryChange(nextCategoryId: string | null) {
    const resolvedCategoryId = nextCategoryId ?? ''
    setCategoryId(resolvedCategoryId)
    clearInvalidField('category')

    const nextCategory = categoriesQuery.data?.find(
      (category) => category.id === resolvedCategoryId,
    )
    const nextSlug = nextCategory?.slug.toUpperCase() ?? ''
    const isNextPabili = Boolean(
      nextSlug === 'PABILI' ||
        nextCategory?.label.toUpperCase().includes('PABILI'),
    )
    const isNextOptionalDropoff =
      nextSlug === 'LIPAT_GAMIT' || nextSlug === 'OTHER'
    const hasSavedAddresses = savedAddresses.length > 0

    if (!isNextOptionalDropoff) {
      setIncludeOptionalDropoff(false)
    }

    if (isNextPabili) {
      setPickupLocation((previous) => ({
        ...previous,
        useSavedAddress: false,
      }))
      setDropoffLocation((previous) => ({
        ...previous,
        useSavedAddress: hasSavedAddresses,
        selectedAddressId: previous.selectedAddressId || defaultAddressId,
      }))
    } else if (isNextOptionalDropoff) {
      setPickupLocation((previous) => ({
        ...previous,
        useSavedAddress: hasSavedAddresses,
        selectedAddressId: previous.selectedAddressId || defaultAddressId,
      }))
      setDropoffLocation((previous) => ({
        ...previous,
        useSavedAddress: false,
      }))
    } else {
      setDropoffLocation((previous) => ({
        ...previous,
        useSavedAddress: hasSavedAddresses,
        selectedAddressId: previous.selectedAddressId || defaultAddressId,
      }))
    }
  }

  function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setInvalidField(null)

    const trimmedTitle = title.trim()
    const trimmedDescription = description.trim()
    const parsedBudgetPesos = Number(budgetPesos)
    const parsedItemBudgetPesos = itemBudgetPesos.trim()
      ? Number(itemBudgetPesos)
      : undefined
    const parsedExpiresInMinutes = Number(expiresInMinutes)

    if (!categoryId) {
      reportFieldError(
        'category',
        'task-category',
        'Please select a task category.',
      )
      return
    }

    if (!trimmedTitle) {
      reportFieldError('title', 'task-title', 'Please enter a task title.')
      return
    }

    if (!trimmedDescription) {
      reportFieldError(
        'description',
        'task-description',
        'Please enter task instructions.',
      )
      return
    }

    if (
      Number.isNaN(parsedBudgetPesos) ||
      parsedBudgetPesos < MINIMUM_FEE_PESOS
    ) {
      reportFieldError(
        'budget',
        'task-budget',
        `Service fee must be at least ₱${MINIMUM_FEE_PESOS}.00.`,
      )
      return
    }

    if (
      parsedItemBudgetPesos !== undefined &&
      (Number.isNaN(parsedItemBudgetPesos) || parsedItemBudgetPesos < 0)
    ) {
      reportFieldError(
        'itemBudget',
        'item-budget',
        'Estimated item budget must be a valid amount.',
      )
      return
    }

    const payload: CreateTaskPayload = {
      title: trimmedTitle,
      description: trimmedDescription,
      categoryId,
      budgetCentavos: convertPesosToCentavos(parsedBudgetPesos),
      paymentMethod,
      expiresInMinutes:
        !Number.isNaN(parsedExpiresInMinutes) && parsedExpiresInMinutes >= 10
          ? Math.round(parsedExpiresInMinutes)
          : 60,
      ...(isPabiliCategory && parsedItemBudgetPesos !== undefined
        ? {
          itemBudgetCentavos: convertPesosToCentavos(parsedItemBudgetPesos),
          pabiliFundingMethod,
        }
        : {}),
    }

    if (isOptionalDropoffCategory && !includeOptionalDropoff) {
      const resolvedTaskLocation = validateAndBuildLocationPayload(
        pickupLocation,
        'pickup',
        'the task location',
      )
      if (!resolvedTaskLocation) return

      if (resolvedTaskLocation.addressId) {
        payload.addressId = resolvedTaskLocation.addressId
      } else if (resolvedTaskLocation.address) {
        payload.address = resolvedTaskLocation.address
      }
    } else {
      if (hasTwoLocations) {
        const resolvedPickup = validateAndBuildLocationPayload(
          pickupLocation,
          'pickup',
          isPabiliCategory
            ? 'the store / pickup location'
            : 'the pickup location',
        )
        if (!resolvedPickup) return

        if (resolvedPickup.addressId) {
          payload.pickupAddressId = resolvedPickup.addressId
        } else if (resolvedPickup.address) {
          payload.pickupAddress = resolvedPickup.address
        }
      }

      const resolvedDropoff = validateAndBuildLocationPayload(
        dropoffLocation,
        'dropoff',
        hasTwoLocations ? 'the dropoff location (TO)' : 'the task location',
      )
      if (!resolvedDropoff) return

      if (resolvedDropoff.addressId) {
        payload.addressId = resolvedDropoff.addressId
      } else if (resolvedDropoff.address) {
        payload.address = resolvedDropoff.address
      }
    }

    if (hasTwoLocations) {
      const hasSameSavedAddress =
        Boolean(payload.pickupAddressId) &&
        payload.pickupAddressId === payload.addressId

      if (hasSameSavedAddress) {
        toast.error(
          isOptionalDropoffCategory
            ? 'Pickup and dropoff cannot be the same saved address. Choose a different location, or select "No, one location" above.'
            : 'Pickup and dropoff cannot be the same saved address. Choose a different store or destination.',
        )
        const element = document.getElementById('pickup-saved-address')
        element?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        element?.focus()
        return
      }

      const hasSameCoordinates =
        Boolean(payload.pickupAddress) &&
        Boolean(payload.address) &&
        Math.abs(
          payload.pickupAddress!.latitude - payload.address!.latitude,
        ) < 0.00001 &&
        Math.abs(
          payload.pickupAddress!.longitude - payload.address!.longitude,
        ) < 0.00001

      if (hasSameCoordinates) {
        toast.error(
          isOptionalDropoffCategory
            ? 'Pickup and dropoff cannot be at the exact same coordinates. Move a pin, or select "No, one location" above.'
            : 'Pickup and dropoff cannot be at the exact same coordinates.',
        )
        const element = document.getElementById('dropoff-latitude-input')
        element?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        element?.focus()
        return
      }
    }

    const shouldRefreshSavedAddresses = Boolean(
      payload.address?.saveToFavorites ||
        payload.pickupAddress?.saveToFavorites,
    )

    createTaskMutation.mutate(payload, {
      onSuccess: (createdTask) => {
        if (shouldRefreshSavedAddresses) {
          void refreshCurrentUser()
        }
        toast.success(
          'Task posted! Nearby Ka-Ekstra workers are being notified.',
        )
        router.push(`/tasks/${createdTask.id}`)
      },
      onError: (error) => {
        const message =
          error instanceof ApiError
            ? error.message
            : 'Unable to post your task right now.'
        toast.error(message)
      },
    })
  }

  const isSameSavedAddressSelected =
    hasTwoLocations &&
    pickupLocation.useSavedAddress &&
    dropoffLocation.useSavedAddress &&
    Boolean(pickupLocation.selectedAddressId) &&
    pickupLocation.selectedAddressId === dropoffLocation.selectedAddressId

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Task Details</CardTitle>
          <CardDescription>
            Describe what you need help with so a neighbor can accept quickly.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="task-category">Category *</Label>
            <Select
              value={categoryId || null}
              onValueChange={handleCategoryChange}
            >
              <SelectTrigger
                id="task-category"
                className="w-full"
                aria-invalid={invalidField === 'category'}
              >
                <SelectValue placeholder={categoryPlaceholder}>
                  {selectedCategory?.label ?? categoryPlaceholder}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {categoriesQuery.data?.map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    {category.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-title">Title *</Label>
            <Input
              id="task-title"
              required
              aria-invalid={invalidField === 'title'}
              value={title}
              onChange={(event) => {
                setTitle(event.target.value)
                clearInvalidField('title')
              }}
              placeholder={taskPlaceholders.title}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-description">Instructions *</Label>
            <Textarea
              id="task-description"
              required
              rows={4}
              aria-invalid={invalidField === 'description'}
              value={description}
              onChange={(event) => {
                setDescription(event.target.value)
                clearInvalidField('description')
              }}
              placeholder={taskPlaceholders.description}
            />
          </div>
        </CardContent>
      </Card>

      {isOptionalDropoffCategory ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50/80 px-4 py-3">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-neutral-900">
              Are pickup and dropoff in separate locations?
            </p>
            <p className="text-xs text-neutral-600">
              {includeOptionalDropoff
                ? 'Set the pickup (FROM) and dropoff (TO) addresses separately below.'
                : 'Keep this off if everything happens at one address.'}
            </p>
          </div>
          <div
            role="group"
            aria-label="Separate pickup and dropoff locations"
            className="flex gap-1.5 rounded-lg border border-neutral-200 bg-white p-1"
          >
            <Button
              type="button"
              variant={!includeOptionalDropoff ? 'default' : 'ghost'}
              size="sm"
              aria-pressed={!includeOptionalDropoff}
              onClick={() => setIncludeOptionalDropoff(false)}
              className={
                !includeOptionalDropoff
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'text-neutral-700'
              }
            >
              No, one location
            </Button>
            <Button
              type="button"
              variant={includeOptionalDropoff ? 'default' : 'ghost'}
              size="sm"
              aria-pressed={includeOptionalDropoff}
              onClick={() => setIncludeOptionalDropoff(true)}
              className={
                includeOptionalDropoff
                  ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                  : 'text-neutral-700'
              }
            >
              Yes, separate
            </Button>
          </div>
        </div>
      ) : null}

      {shouldShowPickupSection ? (
        <TaskLocationSection
          fieldPrefix="pickup"
          title={
            isPabiliCategory
              ? 'Store / Pickup Location'
              : hasTwoLocations
                ? 'Pickup / Starting Location'
                : 'Task Location'
          }
          description={
            isPabiliCategory
              ? 'Pin the exact store or market where the worker should buy the items.'
              : hasTwoLocations
                ? 'Pin the exact starting address where the worker should pick up items.'
                : 'Choose a saved address or pin the exact barangay location on the map.'
          }
          accentColor={hasTwoLocations ? 'indigo' : 'emerald'}
          showLocationLabelInput={hasTwoLocations}
          locationLabelPlaceholder={
            isPabiliCategory
              ? 'e.g. Mercury Drug Crossing'
              : 'e.g. Old Apartment Lobby'
          }
          savedAddresses={savedAddresses}
          profileLocationQuery={profileLocationQuery}
          profileCityFallbackQuery={profileCityFallbackQuery}
          value={pickupLocation}
          onChange={setPickupLocation}
          invalidField={extractLocationInvalidField(invalidField, 'pickup')}
          onClearInvalidField={(field) =>
            clearInvalidField(`pickup-${field}` as InvalidField)
          }
        />
      ) : null}

      {shouldShowDropoffSection ? (
        <TaskLocationSection
          fieldPrefix="dropoff"
          title={
            hasTwoLocations ? 'Dropoff / Delivery Location' : 'Task Location'
          }
          description={
            hasTwoLocations
              ? 'Pin the exact delivery or destination address where the worker should go.'
              : 'Choose a saved address or pin the exact barangay location on the map.'
          }
          accentColor="emerald"
          savedAddresses={savedAddresses}
          profileLocationQuery={profileLocationQuery}
          profileCityFallbackQuery={profileCityFallbackQuery}
          value={dropoffLocation}
          onChange={setDropoffLocation}
          invalidField={extractLocationInvalidField(invalidField, 'dropoff')}
          onClearInvalidField={(field) =>
            clearInvalidField(`dropoff-${field}` as InvalidField)
          }
        />
      ) : null}

      {isSameSavedAddressSelected ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
          {isOptionalDropoffCategory
            ? 'Pickup and dropoff cannot be the same saved address. Choose a different location, or select "No, one location" above.'
            : 'Pickup and dropoff cannot be the same saved address. Choose a different store or destination before posting.'}
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Budget &amp; Payment</CardTitle>
          <CardDescription>
            Minimum service fee is ₱{MINIMUM_FEE_PESOS}.00.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="task-budget">Service Fee (₱) *</Label>
              <Input
                id="task-budget"
                type="number"
                min={MINIMUM_FEE_PESOS}
                step="5"
                required
                aria-invalid={invalidField === 'budget'}
                value={budgetPesos}
                onChange={(event) => {
                  setBudgetPesos(event.target.value)
                  clearInvalidField('budget')
                }}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="task-expiry">Auto-cancel after (minutes)</Label>
              <Input
                id="task-expiry"
                type="number"
                min={10}
                max={4320}
                value={expiresInMinutes}
                onChange={(event) => setExpiresInMinutes(event.target.value)}
              />
            </div>
          </div>

          {isPabiliCategory ? (
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="item-budget">Estimated Item Cost (₱)</Label>
                <Input
                  id="item-budget"
                  type="number"
                  min={0}
                  step="10"
                  aria-invalid={invalidField === 'itemBudget'}
                  value={itemBudgetPesos}
                  onChange={(event) => {
                    setItemBudgetPesos(event.target.value)
                    clearInvalidField('itemBudget')
                  }}
                  placeholder="e.g. 500"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pabili-funding">Item Funding Method</Label>
                <Select
                  value={pabiliFundingMethod}
                  onValueChange={(value) => {
                    if (value) {
                      setPabiliFundingMethod(value as PabiliFundingMethod)
                    }
                  }}
                >
                  <SelectTrigger id="pabili-funding" className="w-full">
                    <SelectValue placeholder="Select funding method">
                      {selectedFundingDetails.label}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="WORKER_ABONO">
                      {PABILI_FUNDING_DETAILS.WORKER_ABONO.label}
                    </SelectItem>
                    <SelectItem value="MERCHANT_DIRECT_QR">
                      {PABILI_FUNDING_DETAILS.MERCHANT_DIRECT_QR.label}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <p className="flex items-start gap-2 text-xs text-emerald-900/80 sm:col-span-2">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                <span>{selectedFundingDetails.description}</span>
              </p>
            </div>
          ) : null}

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-neutral-800">
              Preferred Payment Method
            </legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {PAYMENT_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setPaymentMethod(option.value)}
                  aria-pressed={paymentMethod === option.value}
                  className={`rounded-xl border px-3 py-2.5 text-left transition ${paymentMethod === option.value
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                    : 'border-neutral-300 bg-white text-neutral-700 hover:border-neutral-400'
                    }`}
                >
                  <span className="block text-sm font-semibold">
                    {option.label}
                  </span>
                  <span className="block text-xs text-neutral-600">
                    {option.description}
                  </span>
                </button>
              ))}
            </div>
          </fieldset>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link
          href="/tasks"
          className={buttonVariants({ variant: 'outline' })}
        >
          Cancel
        </Link>
        <Button
          type="submit"
          disabled={createTaskMutation.isPending}
          className="bg-emerald-600 text-white hover:bg-emerald-700"
        >
          {createTaskMutation.isPending ? 'Posting task...' : 'Post Task'}
        </Button>
      </div>
    </form>
  )
}
