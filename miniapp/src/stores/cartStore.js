import { create } from 'zustand';

const CART_KEY = 'bakery_cart';

function loadCart() {
  try {
    const saved = localStorage.getItem(CART_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
}

export const useCartStore = create((set, get) => ({
  items: loadCart(),

  addItem(product, quantity = 1) {
    set(state => {
      const existing = state.items.find(i => i.product.id === product.id);
      let items;
      if (existing) {
        items = state.items.map(i =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + quantity } : i
        );
      } else {
        items = [...state.items, { product, quantity, price: product.price }];
      }
      localStorage.setItem(CART_KEY, JSON.stringify(items));
      return { items };
    });
  },

  updateQuantity(productId, quantity) {
    set(state => {
      const items = quantity <= 0
        ? state.items.filter(i => i.product.id !== productId)
        : state.items.map(i => i.product.id === productId ? { ...i, quantity } : i);
      localStorage.setItem(CART_KEY, JSON.stringify(items));
      return { items };
    });
  },

  removeItem(productId) {
    set(state => {
      const items = state.items.filter(i => i.product.id !== productId);
      localStorage.setItem(CART_KEY, JSON.stringify(items));
      return { items };
    });
  },

  loadItems(orderItems) {
    const items = orderItems.map(i => ({
      product: {
        id: i.productId || i.product?.id,
        name: i.productName || i.product?.name || 'Товар',
        price: i.price ?? i.product?.price ?? 0,
        imageUrl: i.product?.imageUrl || i.imageUrl
      },
      quantity: i.quantity,
      price: i.price ?? i.product?.price ?? 0
    }));
    localStorage.setItem(CART_KEY, JSON.stringify(items));
    set({ items });
  },

  clear() {
    localStorage.removeItem(CART_KEY);
    set({ items: [] });
  },

  get total() {
    return get().items.reduce((sum, i) => sum + (i.price || 0) * i.quantity, 0);
  },

  get itemCount() {
    return get().items.reduce((sum, i) => sum + i.quantity, 0);
  }
}));
