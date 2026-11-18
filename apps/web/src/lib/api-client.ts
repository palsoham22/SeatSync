/**
 * SeatSync Typed API Client for Next.js Frontend
 * Communicates with the API Gateway on port 3001
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'USER' | 'ADMIN';
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  role?: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface Movie {
  id: string;
  title: string;
  description: string;
  language: string;
  genre: string;
  duration: number;
  releaseDate: string;
  posterUrl: string | null;
  status: 'UPCOMING' | 'NOW_SHOWING' | 'ENDED';
}

export interface Screen {
  id: string;
  name: string;
  theatreId: string;
  totalSeats: number;
}

export interface Theatre {
  id: string;
  name: string;
  address: string;
  city: string;
  screens?: { id: string; name: string; totalSeats: number }[];
}

export interface Show {
  id: string;
  movieId: string;
  screenId: string;
  startTime: string;
  endTime: string;
  basePrice: string | number;
  status: 'SCHEDULED' | 'CANCELLED' | 'COMPLETED';
  movie?: Movie;
  screen?: Screen & { theatre?: Theatre };
}

export interface SeatAvailabilityItem {
  id: string;
  seatId: string;
  row: string;
  seatNumber: string;
  seatType: 'REGULAR' | 'PREMIUM' | 'RECLINER';
  status: 'AVAILABLE' | 'HELD' | 'CONFIRMED';
  effectiveStatus: 'AVAILABLE' | 'HELD' | 'CONFIRMED';
  isAvailable: boolean;
  price: number;
  holdExpiresAt?: string | null;
}

export interface SeatAvailabilityResponse {
  showId: string;
  startTime: string;
  endTime: string;
  basePrice: number;
  movie: { id: string; title: string; duration: number; language: string; genre: string };
  theatre: { id: string; name: string; city: string };
  screen: { id: string; name: string; totalSeats: number };
  totalSeats: number;
  availableSeats: number;
  heldSeats: number;
  confirmedSeats: number;
  seats: SeatAvailabilityItem[];
  rows: Record<string, SeatAvailabilityItem[]>;
}

export interface HeldSeatItem {
  seatId: string;
  row: string;
  seatNumber: string;
  seatType: 'REGULAR' | 'PREMIUM' | 'RECLINER';
  price: number;
}

export interface SeatHold {
  holdId: string;
  showId: string;
  userId: string;
  status: 'ACTIVE' | 'RELEASED' | 'EXPIRED' | 'BOOKED';
  seatIds: string[];
  expiresAt: string;
  totalPrice: number;
  seats: HeldSeatItem[];
  lockingStrategy: 'PESSIMISTIC' | 'OPTIMISTIC';
}

export interface BookingSeatItem {
  id: string;
  showSeatId: string;
  seatId: string;
  row: string;
  seatNumber: string;
  seatType: 'REGULAR' | 'PREMIUM' | 'RECLINER';
  price: number;
}

export interface Booking {
  id: string;
  userId: string;
  showId: string;
  status: 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'EXPIRED' | 'PAYMENT_FAILED';
  totalAmount: number;
  createdAt: string;
  updatedAt: string;
  movie: {
    id: string;
    title: string;
    duration: number;
  };
  theatre: {
    id: string;
    name: string;
    city: string;
  };
  screen: {
    id: string;
    name: string;
  };
  show: {
    startTime: string;
    endTime: string;
  };
  items: BookingSeatItem[];
}

export interface Payment {
  id: string;
  bookingId: string;
  amount: number;
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';
  method: 'UPI' | 'CARD' | 'WALLET';
  provider: string;
  providerTransactionId?: string | null;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InitiatePaymentPayload {
  method?: 'UPI' | 'CARD' | 'WALLET';
  simulationScenario?: 'SUCCESS' | 'FAILED' | 'PENDING' | 'TIMEOUT';
}

class ApiError extends Error {
  constructor(public status: number, message: string, public data?: unknown) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
  const headers = new Headers(options.headers || {});

  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const message = data?.message || data?.error || `Request failed with status ${res.status}`;
    throw new ApiError(res.status, Array.isArray(message) ? message.join(', ') : message, data);
  }

  return data as T;
}

export const apiClient = {
  auth: {
    register: (payload: RegisterPayload) =>
      request<AuthResponse>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    login: (payload: LoginPayload) =>
      request<AuthResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    getMe: (token: string) =>
      request<User>('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      }),
  },

  movies: {
    list: (params: { status?: string; genre?: string; search?: string; page?: number; limit?: number } = {}) => {
      const query = new URLSearchParams();
      if (params.status) query.set('status', params.status);
      if (params.genre) query.set('genre', params.genre);
      if (params.search) query.set('search', params.search);
      if (params.page) query.set('page', params.page.toString());
      if (params.limit) query.set('limit', params.limit.toString());
      const qs = query.toString();
      return request<PaginatedResult<Movie>>(`/api/movies${qs ? `?${qs}` : ''}`);
    },

    get: (id: string) => request<Movie>(`/api/movies/${id}`),

    getShows: (id: string, params: { city?: string; date?: string } = {}) => {
      const query = new URLSearchParams();
      if (params.city) query.set('city', params.city);
      if (params.date) query.set('date', params.date);
      const qs = query.toString();
      return request<Show[]>(`/api/movies/${id}/shows${qs ? `?${qs}` : ''}`);
    },
  },

  theatres: {
    list: (params: { city?: string; page?: number; limit?: number } = {}) => {
      const query = new URLSearchParams();
      if (params.city) query.set('city', params.city);
      if (params.page) query.set('page', params.page.toString());
      if (params.limit) query.set('limit', params.limit.toString());
      const qs = query.toString();
      return request<PaginatedResult<Theatre>>(`/api/theatres${qs ? `?${qs}` : ''}`);
    },

    get: (id: string) => request<Theatre>(`/api/theatres/${id}`),

    getScreens: (id: string) => request<Screen[]>(`/api/theatres/${id}/screens`),
  },

  shows: {
    list: (params: { movieId?: string; theatreId?: string; screenId?: string; date?: string; page?: number; limit?: number } = {}) => {
      const query = new URLSearchParams();
      if (params.movieId) query.set('movieId', params.movieId);
      if (params.theatreId) query.set('theatreId', params.theatreId);
      if (params.screenId) query.set('screenId', params.screenId);
      if (params.date) query.set('date', params.date);
      if (params.page) query.set('page', params.page.toString());
      if (params.limit) query.set('limit', params.limit.toString());
      const qs = query.toString();
      return request<PaginatedResult<Show>>(`/api/shows${qs ? `?${qs}` : ''}`);
    },

    get: (id: string) => request<Show>(`/api/shows/${id}`),

    getSeats: (showId: string) => request<SeatAvailabilityResponse>(`/api/shows/${showId}/seats`),
  },

  holds: {
    create: (
      showId: string,
      seatIds: string[],
      token: string,
      strategy?: 'PESSIMISTIC' | 'OPTIMISTIC',
      idempotencyKey?: string,
    ) => {
      const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
      if (idempotencyKey) headers['idempotency-key'] = idempotencyKey;
      return request<SeatHold>(`/api/shows/${showId}/holds`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ seatIds, strategy }),
      });
    },

    release: (holdId: string, token: string) =>
      request<{ message: string; holdId: string }>(`/api/holds/${holdId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }),
  },

  bookings: {
    create: (
      data: { holdId: string; showId: string; seatIds?: string[] },
      token: string,
      idempotencyKey?: string,
    ) => {
      const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
      if (idempotencyKey) headers['idempotency-key'] = idempotencyKey;
      return request<Booking>('/api/bookings', {
        method: 'POST',
        headers,
        body: JSON.stringify(data),
      });
    },

    getMyBookings: (token: string) =>
      request<Booking[]>('/api/bookings/me', {
        headers: { Authorization: `Bearer ${token}` },
      }),

    get: (id: string, token: string) =>
      request<Booking>(`/api/bookings/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),

    cancel: (id: string, token: string) =>
      request<Booking>(`/api/bookings/${id}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }),
  },

  payments: {
    initiate: (
      bookingId: string,
      data: InitiatePaymentPayload,
      token: string,
      idempotencyKey?: string,
    ) => {
      const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
      if (idempotencyKey) headers['idempotency-key'] = idempotencyKey;
      return request<Payment>(`/api/bookings/${bookingId}/payments`, {
        method: 'POST',
        headers,
        body: JSON.stringify(data),
      });
    },

    get: (paymentId: string, token: string) =>
      request<Payment>(`/api/payments/${paymentId}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),

    getBookingPayments: (bookingId: string, token: string) =>
      request<Payment[]>(`/api/bookings/${bookingId}/payments`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
  },
};
