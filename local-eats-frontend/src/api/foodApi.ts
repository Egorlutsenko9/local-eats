import { ENABLE_FALLBACK_MOCKS } from './config'
import { httpRequest, ApiError } from './http'
import { addCustomerAddress, getCustomerAddresses } from './customersApi'
import { mockDishes, mockRestaurants } from '../data/mockData'
import { DELIVERY_FEE_UAH, getRestaurantServiceFee } from '../utils/pricing'
import type {
  CreateOrderRequest,
  Dish,
  Order,
  OrderStatus,
  Restaurant,
  UpdateOrderStatusRequest,
} from '../types'

const LOCAL_ORDERS_KEY = 'localeats-fallback-orders'

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function getFallbackOrders(): Order[] {
  const raw = localStorage.getItem(LOCAL_ORDERS_KEY)
  if (!raw) {
    localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify([]))
    return []
  }

  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function setFallbackOrders(orders: Order[]): void {
  localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(orders))
}

function createFallbackOrderFromPayload(payload: CreateOrderRequest): Order {
  const restaurant = mockRestaurants.find(
    (item) => item.id === payload.restaurantId,
  )
  const subtotal = payload.items.reduce((sum, item) => {
    const dish = mockDishes.find((dishItem) => dishItem.id === item.menuItemId)
    return sum + (dish?.price ?? 0) * item.quantity
  }, 0)

  const deliveryFee = restaurant?.deliveryFee ?? DELIVERY_FEE_UAH
  const serviceFee =
    restaurant?.serviceFee ?? getRestaurantServiceFee(payload.restaurantId)

  return {
    id: `o${Date.now()}`,
    publicCode: String(Math.floor(1000 + Math.random() * 8999)),
    restaurantId: payload.restaurantId,
    restaurantName: restaurant?.name ?? 'Ресторан',
    customerName: 'Поточний користувач',
    customerPhone: '',
    address: payload.deliveryAddressText,
    paymentMethod: payload.paymentMethod,
    status: 'CREATED',
    items: payload.items.map((item) => {
      const dish = mockDishes.find(
        (dishItem) => dishItem.id === item.menuItemId,
      )
      return {
        dishId: item.menuItemId,
        name: dish?.name ?? 'Страва',
        price: dish?.price ?? 0,
        qty: item.quantity,
      }
    }),
    subtotal,
    deliveryFee,
    serviceFee,
    total: subtotal + deliveryFee + serviceFee,
    createdAt: new Date().toISOString(),
  }
}

function shouldFallback(error: unknown): boolean {
  if (!ENABLE_FALLBACK_MOCKS) {
    return false
  }

  if (error instanceof ApiError) {
    return [400, 404, 405, 409, 422, 501, 502, 503, 504].includes(error.status)
  }

  return true
}

function firstNonEmptyString(...values: Array<unknown>): string | null {
  for (const value of values) {
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim()
    }
  }
  return null
}

function hashString(value: string): number {
  let hash = 0
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index)
    hash |= 0
  }
  return Math.abs(hash)
}

function pickDeterministicImage(images: string[], key: string): string {
  if (images.length === 0) return ''
  const index = hashString(key) % images.length
  return images[index]
}

const restaurantFallbackImages: string[] = [
  'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1559339352-11d035aa65de?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1599974579688-8dbdd335c77f?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1565958011703-44f9829ba187?auto=format&fit=crop&w=1200&q=80',
]

const dishFallbackImages: string[] = [
  'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1604382354936-07c5d9983bd3?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1473093295043-cdd812d0e601?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1617196034796-73dfa7b1fd56?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1576402187878-974f70c890a5?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1553979459-d2229ba7433b?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1571091718767-18b5b1457add?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1512058454905-6b841e7ad132?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1626200419199-391ae4be7a41?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1613145993480-9e17a712f43f?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1565299585323-38174c4a6e0f?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1533134242443-d4fd215305ad?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?auto=format&fit=crop&w=700&q=80',
]

const restaurantImageByName: Record<string, string> = {
  'Green Bowl':
    'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=1200&q=80',
  'Pizza Misto':
    'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=1200&q=80',
  'Sushi Lane':
    'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=1200&q=80',
  'Burger Port':
    'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=1200&q=80',
  'Wok Republic':
    'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=1200&q=80',
  'Khinkali House':
    'https://imageproxy.wolt.com/assets/67332fb8f45db57ef600c284',
  'Taco Norte':
    'https://images.unsplash.com/photo-1599974579688-8dbdd335c77f?auto=format&fit=crop&w=1200&q=80',
  'Sweet Cloud':
    'https://images.unsplash.com/photo-1565958011703-44f9829ba187?auto=format&fit=crop&w=1200&q=80',
}

const dishImageByName: Record<string, string> = {
  'Тако з яловичиною':
    'https://images.unsplash.com/photo-1552332386-f8dd00dc2f85?auto=format&fit=crop&w=700&q=80&v=20260527',
  'Смажений рис з креветкою':
    'https://images.unsplash.com/photo-1559847844-5315695dadae?auto=format&fit=crop&w=700&q=80&v=20260527',

  Філадельфія:
    'https://images.unsplash.com/photo-1553621042-f6e147245754?auto=format&fit=crop&w=700&q=80',
  Каліфорнія:
    'https://images.unsplash.com/photo-1611143669185-af224c5e3252?auto=format&fit=crop&w=700&q=80',
  'Сет №2':
    'https://images.pexels.com/photos/36292344/pexels-photo-36292344.jpeg?auto=compress&cs=tinysrgb&w=700',
  'Сет №1':
    'https://images.pexels.com/photos/11783273/pexels-photo-11783273.jpeg?auto=compress&cs=tinysrgb&w=700',

  Пепероні:
    'https://images.unsplash.com/photo-1628840042765-356cda07504e?auto=format&fit=crop&w=700&q=80',
  Карбонара:
    'https://images.unsplash.com/photo-1612874742237-6526221588e3?auto=format&fit=crop&w=700&q=80',
  Болоньєзе:
    'https://images.unsplash.com/photo-1622973536968-3ead9e780960?auto=format&fit=crop&w=700&q=80',
  'Паста Карбонара':
    'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?auto=format&fit=crop&w=700&q=80',
  'Подвійний бургер':
    'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=700&q=80',
  'Картопля фрі':
    'https://images.unsplash.com/photo-1576107232684-1279f390859f?auto=format&fit=crop&w=700&q=80',
  Нагетси:
    'https://images.unsplash.com/photo-1562967914-608f82629710?auto=format&fit=crop&w=700&q=80',
  'Хінкалі класичні 5 шт':
    'https://thespicyspice.com/wp-content/uploads/2024/06/image-21.jpeg',
  'Хачапурі по-аджарськи':
    'https://i.obozrevatel.com/food/recipemain/2019/1/29/retseptyi-hachapuri.jpg?size=636x424',

  'Боул з тунцем':
    'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=700&q=80',
  'Салат з куркою':
    'https://images.unsplash.com/photo-1546793665-c74683f339c1?auto=format&fit=crop&w=700&q=80',
  Цезар:
    'https://images.unsplash.com/photo-1550304943-4f24f54ddde9?auto=format&fit=crop&w=700&q=80',
}

function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’`"]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizeRestaurantRating(value: unknown): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 0
  }

  return Math.min(5, Math.round(parsed * 10) / 10)
}

const normalizedDishImageByName: Record<string, string> = Object.fromEntries(
  Object.entries(dishImageByName).map(([name, url]) => [
    normalizeName(name),
    url,
  ]),
)

const forcedRestaurantImageNames = new Set<string>(['Khinkali House'])
const forcedDishImageNames = new Set<string>([
  'Тако з яловичиною',
  'Смажений рис з креветкою',
  'Хінкалі класичні 5 шт',
  'Хачапурі по-аджарськи',
])

export function toRestaurant(raw: any): Restaurant {
  const id = String(raw?.id ?? raw?.restaurantId ?? '')
  const name =
    firstNonEmptyString(
      raw?.name,
      raw?.title,
      raw?.restaurantName,
      'Ресторан',
    ) ?? 'Ресторан'
  const fallbackImage = pickDeterministicImage(
    restaurantFallbackImages,
    `${id}:${name}`,
  )
  const forcedImage = forcedRestaurantImageNames.has(name)
    ? restaurantImageByName[name]
    : null

  return {
    id: id || `restaurant-${Date.now()}`,
    name,
    cuisine:
      firstNonEmptyString(raw?.cuisine, raw?.category, 'Ресторан') ??
      'Ресторан',
    minOrderAmount: Number(raw.minOrderAmount ?? 0),
    rating: normalizeRestaurantRating(raw.ratingAvg ?? raw.rating),
    priceTier: (raw.priceTier ?? '$$') as '$' | '$$' | '$$$',
    deliveryTime: String(raw.deliveryTime ?? '20-40 хв'),
    deliveryFee: Number(raw.deliveryFee ?? DELIVERY_FEE_UAH),
    serviceFee: Number(raw.serviceFee ?? getRestaurantServiceFee(id || name)),
    workingHours:
      firstNonEmptyString(raw.workingHours, '09:00-22:00') ?? '09:00-22:00',
    image:
      firstNonEmptyString(
        forcedImage,
        raw.coverUrl,
        raw.image,
        restaurantImageByName[name],
        fallbackImage,
      ) ?? fallbackImage,
    tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
  }
}

export function toDish(raw: any, restaurantId: string): Dish {
  const nameRaw =
    firstNonEmptyString(raw?.name, raw?.title, 'Страва') ?? 'Страва'
  const id = String(raw?.id ?? `${restaurantId}:${nameRaw}`)
  const normalizedNameRaw = normalizeName(nameRaw)
  const fallbackDishImage = pickDeterministicImage(
    dishFallbackImages,
    `${restaurantId}:${id}:${nameRaw}`,
  )
  const isLegacyCarbonara = nameRaw === 'Паста Карбонара'
  const name = isLegacyCarbonara ? 'Паста Альфредо' : nameRaw
  const description = isLegacyCarbonara
    ? 'Паста у вершковому соусі Альфредо з пармезаном.'
    : String(raw?.description ?? '')

  const forcedImage = forcedDishImageNames.has(nameRaw)
    ? dishImageByName[nameRaw]
    : null
  const mappedImage = normalizedDishImageByName[normalizedNameRaw] ?? null
  return {
    id,
    restaurantId,
    status: raw.status ?? 'AVAILABLE',
    restaurantServiceFee: Number(
      raw.restaurantServiceFee ?? getRestaurantServiceFee(restaurantId),
    ),
    name,
    category:
      firstNonEmptyString(raw?.categoryName, raw?.category, 'Меню') ?? 'Меню',
    description,
    price: Number(raw.price ?? 0),
    image:
      firstNonEmptyString(
        forcedImage,
        mappedImage,
        raw.imageUrl,
        raw.image,
        dishImageByName[nameRaw],
        dishImageByName[name],
        fallbackDishImage,
      ) ?? fallbackDishImage,
  }
}

function extractDishesFromCatalog(raw: any, restaurantId: string): Dish[] {
  const categories = Array.isArray(raw?.categories)
    ? raw.categories
    : Array.isArray(raw?.menuCategories)
      ? raw.menuCategories
      : []
  const uncategorizedItems = Array.isArray(raw?.uncategorizedItems)
    ? raw.uncategorizedItems
    : Array.isArray(raw?.menuItems)
      ? raw.menuItems
      : []
  const directItems = Array.isArray(raw?.items) ? raw.items : []

  const fromCategories = categories.flatMap((category: any) => {
    const items = Array.isArray(category?.items) ? category.items : []
    return items.map((item: any) =>
      toDish({ ...item, categoryName: category?.name }, restaurantId),
    )
  })

  const fromUncategorized = uncategorizedItems.map((item: any) =>
    toDish({ ...item, categoryName: 'Інше' }, restaurantId),
  )

  const fromDirectItems = directItems.map((item: any) =>
    toDish(item, restaurantId),
  )
  const merged = [...fromCategories, ...fromUncategorized, ...fromDirectItems]
  const seen = new Set<string>()

  return merged.filter((item) => {
    if (!item.id || seen.has(item.id)) return false
    seen.add(item.id)
    return true
  })
}

const fallbackDishTemplates: Array<
  Pick<Dish, 'name' | 'category' | 'description' | 'price'>
> = [
  {
    name: 'Фірмова страва',
    category: 'Популярне',
    description: 'Фірмова позиція ресторану з найпопулярніших інгредієнтів.',
    price: 219,
  },
  {
    name: 'Сезонний боул',
    category: 'Боул',
    description: 'Легка сезонна страва з овочами та авторським соусом.',
    price: 199,
  },
  {
    name: 'Гаряча закуска',
    category: 'Закуски',
    description: 'Тепла закуска, яку зручно додати до основної страви.',
    price: 149,
  },
  {
    name: 'Суп дня',
    category: 'Супи',
    description: 'Щоденна домашня пропозиція від кухаря.',
    price: 139,
  },
  {
    name: 'Домашній лимонад',
    category: 'Напої',
    description: 'Охолоджений напій з натуральним смаком фруктів.',
    price: 89,
  },
  {
    name: 'Десерт шефа',
    category: 'Десерти',
    description: 'Солодка позиція, яка добре завершує замовлення.',
    price: 129,
  },
]

function ensureFallbackMenuVolume(
  restaurantId: string,
  dishes: Dish[],
): Dish[] {
  const normalized = dishes.map((dish, index) => {
    const fallbackImage = pickDeterministicImage(
      dishFallbackImages,
      `${restaurantId}:${dish.id}:${index}`,
    )
    return {
      ...dish,
      image: firstNonEmptyString(dish.image, fallbackImage) ?? fallbackImage,
    }
  })

  const targetCount = 8
  if (normalized.length >= targetCount) {
    return normalized
  }

  const existingNames = new Set(
    normalized.map((dish) => normalizeName(dish.name)),
  )
  const generated: Dish[] = []
  const missingCount = targetCount - normalized.length

  for (let index = 0; index < missingCount; index += 1) {
    const template = fallbackDishTemplates[index % fallbackDishTemplates.length]
    const suffix = Math.floor(index / fallbackDishTemplates.length) + 1
    const proposedName =
      suffix > 1 ? `${template.name} ${suffix}` : template.name
    const uniqueName = existingNames.has(normalizeName(proposedName))
      ? `${proposedName} ${index + 1}`
      : proposedName

    existingNames.add(normalizeName(uniqueName))

    const id = `fallback-${restaurantId}-${index + 1}`
    generated.push({
      id,
      restaurantId,
      restaurantServiceFee: getRestaurantServiceFee(restaurantId),
      name: uniqueName,
      category: template.category,
      description: template.description,
      price: template.price + index * 7,
      image: pickDeterministicImage(
        dishFallbackImages,
        `${restaurantId}:${id}:${uniqueName}`,
      ),
    })
  }

  return [...normalized, ...generated]
}

function toOrder(raw: any): Order {
  const items = Array.isArray(raw.items)
    ? raw.items.map((item: any) => ({
        dishId: String(item.menuItemId ?? item.dishId ?? item.id),
        name: String(item.nameSnapshot ?? item.name ?? 'Страва'),
        price: Number(item.priceSnapshot ?? item.price ?? 0),
        qty: Number(item.quantity ?? item.qty ?? 1),
      }))
    : []

  return {
    id: String(raw.id ?? raw.orderId),
    version: Number(raw.version ?? 0),
    paymentStatus: String(raw.paymentStatus ?? 'PENDING'),
    restaurantDecisionDeadlineAt: raw.restaurantDecisionDeadlineAt,
    publicCode: String(raw.publicCode ?? raw.id),
    restaurantId: String(raw.restaurantId ?? raw.restaurant?.id ?? 'unknown'),
    restaurantName: String(
      raw.restaurantName ?? raw.restaurant?.name ?? 'Ресторан',
    ),
    contactsRedacted: raw.contactsRedacted === true,
    customerName:
      raw.contactsRedacted === true
        ? ''
        : String(raw.recipientName ?? raw.customerName ?? 'Користувач'),
    customerPhone:
      raw.contactsRedacted === true
        ? ''
        : String(raw.recipientPhone ?? raw.customerPhone ?? ''),
    address:
      raw.contactsRedacted === true
        ? ''
        : String(raw.deliveryAddressText ?? raw.address ?? ''),
    paymentMethod: (raw.paymentMethod ??
      'CARD_ONLINE') as Order['paymentMethod'],
    status: (raw.status ?? 'CREATED') as OrderStatus,
    items,
    subtotal: Number(raw.subtotalPrice ?? raw.subtotal ?? 0),
    deliveryFee: Number(raw.deliveryFee ?? 0),
    serviceFee: Number(raw.serviceFee ?? 0),
    total: Number(raw.totalPrice ?? raw.total ?? 0),
    createdAt: new Date(raw.createdAt ?? Date.now()).toISOString(),
    courierName: raw.courierName ? String(raw.courierName) : undefined,
    courierLocation:
      raw.contactsRedacted !== true &&
      raw?.courierLocation &&
      typeof raw.courierLocation === 'object' &&
      Number.isFinite(Number(raw.courierLocation.latitude)) &&
      Number.isFinite(Number(raw.courierLocation.longitude))
        ? {
            latitude: Number(raw.courierLocation.latitude),
            longitude: Number(raw.courierLocation.longitude),
          }
        : null,
  }
}

function normalizeAddress(value: string): string {
  return value.toLowerCase().replace(/\s+/g, ' ').trim()
}

function sortOrdersNewestFirst(orders: Order[]): Order[] {
  return [...orders].sort((a, b) => {
    const aTime = Number.isFinite(new Date(a.createdAt).getTime())
      ? new Date(a.createdAt).getTime()
      : 0
    const bTime = Number.isFinite(new Date(b.createdAt).getTime())
      ? new Date(b.createdAt).getTime()
      : 0
    return bTime - aTime
  })
}

function parseAddressInput(input: string): {
  city: string
  street: string
  building: string
} {
  const parts = input
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)

  if (parts.length >= 3) {
    return {
      city: parts[0],
      street: parts[1],
      building: parts.slice(2).join(', '),
    }
  }

  if (parts.length === 2) {
    return {
      city: parts[0],
      street: parts[1],
      building: '1',
    }
  }

  return {
    city: 'Київ',
    street: input.trim() || 'Адреса',
    building: '1',
  }
}

export async function getRestaurants(): Promise<{
  data: Restaurant[]
  source: 'api' | 'fallback'
}> {
  try {
    const response = await httpRequest<any[]>('/public/restaurants', {
      auth: false,
    })
    const data = response.map(toRestaurant)
    return { data, source: 'api' }
  } catch (error) {
    if (!shouldFallback(error)) {
      throw error
    }
    return { data: deepClone(mockRestaurants), source: 'fallback' }
  }
}

export async function getRestaurantMenu(restaurantId: string): Promise<{
  data: Dish[]
  catalogVersion: number | null
  source: 'api' | 'fallback'
}> {
  try {
    const response = await httpRequest<any>(
      `/public/restaurants/${restaurantId}/catalog`,
      {
        auth: false,
      },
    )
    const catalogVersion =
      Number.isSafeInteger(response?.catalogVersion) &&
      response.catalogVersion >= 0
        ? (response.catalogVersion as number)
        : null
    return {
      catalogVersion,
      data: extractDishesFromCatalog(response, restaurantId).map((dish) => ({
        ...dish,
        catalogVersion: catalogVersion ?? undefined,
      })),
      source: 'api',
    }
  } catch (error) {
    if (!shouldFallback(error)) {
      throw error
    }
    const fallbackMenu = mockDishes.filter(
      (dish) => dish.restaurantId === restaurantId,
    )
    return {
      catalogVersion: 0,
      data: deepClone(ensureFallbackMenuVolume(restaurantId, fallbackMenu)).map(
        (dish) => ({ ...dish, catalogVersion: 0 }),
      ),
      source: 'fallback',
    }
  }
}

export async function createOrder(
  payload: CreateOrderRequest,
): Promise<{ data: Order; source: 'api' | 'fallback' }> {
  try {
    let customerAddressId = payload.customerAddressId

    if (!customerAddressId) {
      let addresses = await getCustomerAddresses()
      const deliveryAddressText = payload.deliveryAddressText.trim()

      if (deliveryAddressText) {
        const existingMatch = addresses.find((address) => {
          const full = `${address.city}, ${address.street} ${address.building}`
          const noCity = `${address.street} ${address.building}`
          return (
            normalizeAddress(full) === normalizeAddress(deliveryAddressText) ||
            normalizeAddress(noCity) === normalizeAddress(deliveryAddressText)
          )
        })

        if (existingMatch) {
          customerAddressId = existingMatch.id
        } else {
          const parsedAddress = parseAddressInput(deliveryAddressText)
          await addCustomerAddress({
            label: 'Нова адреса',
            city: parsedAddress.city,
            street: parsedAddress.street,
            building: parsedAddress.building,
            isDefault: addresses.length === 0,
          })

          addresses = await getCustomerAddresses()
          const createdMatch = addresses.find((address) => {
            const full = `${address.city}, ${address.street} ${address.building}`
            return (
              normalizeAddress(full) ===
              normalizeAddress(
                `${parsedAddress.city}, ${parsedAddress.street} ${parsedAddress.building}`,
              )
            )
          })
          customerAddressId = createdMatch?.id ?? addresses[0]?.id
        }
      } else if (addresses.length > 0) {
        customerAddressId =
          addresses.find((item) => item.isDefault)?.id ?? addresses[0]?.id
      }

      if (!customerAddressId && addresses.length === 0 && deliveryAddressText) {
        const parsedAddress = parseAddressInput(deliveryAddressText)
        await addCustomerAddress({
          label: 'Основна',
          city: parsedAddress.city,
          street: parsedAddress.street,
          building: parsedAddress.building,
          isDefault: true,
        })
        addresses = await getCustomerAddresses()
        customerAddressId =
          addresses.find((item) => item.isDefault)?.id ?? addresses[0]?.id
      }
    }

    if (!customerAddressId) {
      throw new Error('Додайте адресу у профілі перед оформленням замовлення.')
    }

    const response = await httpRequest<any>('/orders', {
      method: 'POST',
      body: JSON.stringify({
        restaurantId: payload.restaurantId,
        catalogVersion: payload.catalogVersion,
        expectedTotal: payload.expectedTotal,
        checkoutKey: payload.checkoutKey,
        recipientName: payload.recipientName,
        recipientPhone: payload.recipientPhone,
        customerAddressId,
        paymentMethod: payload.paymentMethod,
        customerComment: payload.customerComment ?? null,
        items: payload.items,
      }),
    })

    if (response && typeof response === 'object' && 'id' in response) {
      return { data: toOrder(response), source: 'api' }
    }

    const myOrders = await httpRequest<any[]>('/orders/my')
    if (Array.isArray(myOrders) && myOrders.length > 0) {
      return { data: toOrder(myOrders[0]), source: 'api' }
    }

    throw new ApiError(
      'Order created, but backend did not return created order payload',
      502,
      null,
    )
  } catch (error) {
    if (!shouldFallback(error)) {
      throw error
    }

    // A version/quote/idempotency conflict must never become a simulated success.
    if (error instanceof ApiError && error.status === 409) throw error
    const created = createFallbackOrderFromPayload(payload)
    setFallbackOrders([created, ...getFallbackOrders()])
    return { data: created, source: 'fallback' }
  }
}

export async function getOrdersMe(): Promise<{
  data: Order[]
  source: 'api' | 'fallback'
}> {
  try {
    const response = await httpRequest<any[]>('/orders/my')
    return { data: sortOrdersNewestFirst(response.map(toOrder)), source: 'api' }
  } catch (error) {
    throw error
  }
}

export async function getManagedRestaurants(): Promise<
  Array<{ id: string; name: string }>
> {
  return httpRequest<Array<{ id: string; name: string }>>('/restaurants/me')
}
export async function getOrdersRestaurant(
  restaurantId?: string,
): Promise<{ data: Order[]; source: 'api' }> {
  const restaurants = await getManagedRestaurants()
  const selected = restaurantId
    ? restaurants.filter((r) => r.id === restaurantId)
    : restaurants
  const groups = await Promise.all(
    selected.map(async (restaurant) => {
      const orders = await httpRequest<Record<string, unknown>[]>(
        `/restaurants/${restaurant.id}/orders`,
      )
      return orders.map((raw) =>
        toOrder({ ...raw, restaurantName: restaurant.name }),
      )
    }),
  )
  return { data: sortOrdersNewestFirst(groups.flat()), source: 'api' }
}

export async function getOrdersCourier(): Promise<{
  data: Order[]
  source: 'api'
}> {
  const [active, history] = await Promise.all([
    httpRequest<Record<string, unknown> | null>('/courier/deliveries/active'),
    httpRequest<Record<string, unknown>[]>('/courier/deliveries/history'),
  ])
  return {
    data: sortOrdersNewestFirst([
      ...(active ? [toOrder(active)] : []),
      ...history.map(toOrder),
    ]),
    source: 'api',
  }
}
export async function getAvailableDeliveries(): Promise<Order[]> {
  const rows = await httpRequest<Record<string, unknown>[]>(
    '/courier/deliveries/available',
  )
  return rows.map(toOrder)
}
export async function claimDelivery(orderId: string): Promise<void> {
  await httpRequest(`/courier/deliveries/${orderId}/claim`, { method: 'PATCH' })
}
export async function declineDelivery(orderId: string): Promise<void> {
  await httpRequest(`/courier/deliveries/${orderId}/reject`, {
    method: 'PATCH',
    body: JSON.stringify({ reason: 'Відмова кур’єра' }),
  })
}
export async function cancelCustomerOrder(orderId: string): Promise<void> {
  await httpRequest(`/orders/${orderId}/cancel`, {
    method: 'PATCH',
    body: JSON.stringify({ reason: 'Скасовано клієнтом' }),
  })
}
export async function getOrderDetails(orderId: string): Promise<Order> {
  return toOrder(await httpRequest(`/orders/${orderId}`))
}

export async function getDeliveryDetails(orderId: string): Promise<{
  courierLocation: { latitude: number; longitude: number } | null
}> {
  const details = await httpRequest<any>(`/deliveries/orders/${orderId}`)
  if (
    details?.courierLocation &&
    typeof details.courierLocation === 'object' &&
    Number.isFinite(Number(details.courierLocation.latitude)) &&
    Number.isFinite(Number(details.courierLocation.longitude))
  ) {
    return {
      courierLocation: {
        latitude: Number(details.courierLocation.latitude),
        longitude: Number(details.courierLocation.longitude),
      },
    }
  }

  return { courierLocation: null }
}

export async function updateOrderStatus(
  orderId: string,
  payload: UpdateOrderStatusRequest,
): Promise<{ data: Order | null; source: 'api' | 'fallback' }> {
  try {
    if (payload.status === 'ACCEPTED_BY_RESTAURANT') {
      await httpRequest<void>(`/restaurant-orders/${orderId}/accept`, {
        method: 'PATCH',
      })
      return { data: null, source: 'api' }
    }
    if (payload.status === 'REJECTED_BY_RESTAURANT') {
      await httpRequest<void>(`/restaurant-orders/${orderId}/reject`, {
        method: 'PATCH',
        body: JSON.stringify({ reason: 'Відхилено рестораном' }),
      })
      return { data: null, source: 'api' }
    }
    if (payload.status === 'PREPARING') {
      await httpRequest<void>(
        `/restaurant-orders/${orderId}/start-preparation`,
        { method: 'PATCH' },
      )
      return { data: null, source: 'api' }
    }
    if (payload.status === 'READY_FOR_PICKUP') {
      await httpRequest<void>(
        `/restaurant-orders/${orderId}/ready-for-pickup`,
        { method: 'PATCH' },
      )
      return { data: null, source: 'api' }
    }
    if (payload.status === 'DELIVERING') {
      const current = await httpRequest<{ status: OrderStatus }>(
        `/courier/deliveries/${orderId}`,
      )
      if (current.status === 'ASSIGNED_TO_COURIER')
        await httpRequest<void>(`/courier/deliveries/${orderId}/pick-up`, {
          method: 'PATCH',
        })
      else if (current.status === 'DELIVERING')
        return { data: null, source: 'api' }
      else if (current.status !== 'PICKED_UP')
        throw new Error('Доставка більше не готова до початку.')
      await httpRequest<void>(`/courier/deliveries/${orderId}/start`, {
        method: 'PATCH',
      })
      return { data: null, source: 'api' }
    }
    if (payload.status === 'DELIVERED') {
      await httpRequest<void>(`/courier/deliveries/${orderId}/delivered`, {
        method: 'PATCH',
      })
      return { data: null, source: 'api' }
    }

    throw new ApiError(
      'Status update endpoint not available for this transition',
      404,
      null,
    )
  } catch (error) {
    const strictApiStatuses: OrderStatus[] = [
      'ACCEPTED_BY_RESTAURANT',
      'REJECTED_BY_RESTAURANT',
      'PREPARING',
      'READY_FOR_PICKUP',
      'DELIVERING',
      'DELIVERED',
    ]
    if (strictApiStatuses.includes(payload.status)) {
      throw error
    }

    if (!shouldFallback(error)) {
      throw error
    }

    const orders = getFallbackOrders()
    const updated = orders.map((item) =>
      item.id === orderId ? { ...item, status: payload.status } : item,
    )
    setFallbackOrders(updated)

    const found = updated.find((item) => item.id === orderId) ?? null
    return { data: found, source: 'fallback' }
  }
}

export async function assignCourier(
  orderId: string,
  courierProfileId: string,
): Promise<{ data: Order | null; source: 'api' | 'fallback' }> {
  try {
    const response = await httpRequest<any>(
      `/deliveries/orders/${orderId}/assign-courier`,
      {
        method: 'PATCH',
        body: JSON.stringify({ courierProfileId }),
      },
    )
    if (!response) {
      return { data: null, source: 'api' }
    }
    const mapped: Order = {
      id: String(response.orderId ?? orderId),
      publicCode: String(response.publicCode ?? orderId),
      restaurantId: String(response.restaurantId ?? 'unknown'),
      restaurantName: 'Ресторан',
      customerName: 'Користувач',
      customerPhone: '',
      address: String(response.deliveryAddressText ?? ''),
      paymentMethod: 'CARD_ONLINE',
      status: String(response.status ?? 'ASSIGNED_TO_COURIER') as OrderStatus,
      items: [],
      subtotal: 0,
      deliveryFee: 0,
      serviceFee: 0,
      total: 0,
      createdAt: new Date(response.createdAt ?? Date.now()).toISOString(),
      courierName: "Кур'єр",
    }
    return { data: mapped, source: 'api' }
  } catch (error) {
    throw error
  }
}

export async function reportDeliveryProblem(
  orderId: string,
  payload: {
    type:
      | 'COURIER_DELAY'
      | 'WRONG_ADDRESS'
      | 'DAMAGED_ORDER'
      | 'MISSING_ITEMS'
      | 'OTHER'
    description: string
  },
): Promise<void> {
  try {
    await httpRequest<void>(`/deliveries/orders/${orderId}/problems`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  } catch (error) {
    throw error
  }
}

export async function updateCourierDeliveryLocation(
  orderId: string,
  payload: { latitude: number; longitude: number },
): Promise<void> {
  try {
    await httpRequest<void>(`/courier/deliveries/${orderId}/location`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
  } catch (error) {
    throw error
  }
}
