import { createContext, useContext, useState, useCallback, useEffect } from 'react';

const CartContext = createContext(null);
const CART_STORAGE_KEY = 'softseason_cart';

const generateCartItemId = () => {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
};

// Фиксированные размеры (не из БД)
export const SIZES = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL'];

export const CartProvider = ({ children }) => {
    const [items, setItems] = useState([]);

    useEffect(() => {
        const saved = localStorage.getItem(CART_STORAGE_KEY);
        if (saved) {
            try {
                setItems(JSON.parse(saved));
            } catch (e) {
                console.error('Ошибка загрузки корзины:', e);
            }
        }
    }, []);

    useEffect(() => {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    }, [items]);

    const addToCart = useCallback((product, selectedSize = 'M', qty = 1) => {
        for (let i = 0; i < qty; i++) {
            const newItem = {
                product: { ...product },
                size: selectedSize,
                price: product.price,
                qty: 1,
                cartItemId: generateCartItemId(),
            };
            setItems(prev => [...prev, newItem]);
        }
    }, []);

    const removeFromCart = useCallback((cartItemId) => {
        setItems(prev => prev.filter(i => i.cartItemId !== cartItemId));
    }, []);

    const updateItemSize = useCallback((cartItemId, newSize) => {
        setItems(prev => prev.map(i =>
            i.cartItemId === cartItemId ? { ...i, size: newSize } : i
        ));
    }, []);

    const updateQty = useCallback((cartItemId, qty) => {
        if (qty <= 0) {
            return removeFromCart(cartItemId);
        }
        setItems(prev => prev.map(i =>
            i.cartItemId === cartItemId ? { ...i, qty } : i
        ));
    }, [removeFromCart]);

    const duplicateItem = useCallback((cartItemId) => {
        setItems(prev => {
            const item = prev.find(i => i.cartItemId === cartItemId);
            if (!item) return prev;
            const newItem = {
                ...item,
                cartItemId: generateCartItemId(),
            };
            return [...prev, newItem];
        });
    }, []);

    const clearCart = useCallback(() => setItems([]), []);

    const total = items.reduce((sum, i) => sum + (i.price * (i.qty || 1)), 0);
    const count = items.reduce((sum, i) => sum + (i.qty || 1), 0);

    return (
        <CartContext.Provider value={{
            items, addToCart, removeFromCart,
            updateItemSize, updateQty, duplicateItem,
            clearCart, total, count
        }}>
            {children}
        </CartContext.Provider>
    );
};

export const useCart = () => {
    const ctx = useContext(CartContext);
    if (!ctx) throw new Error('useCart must be used within CartProvider');
    return ctx;
};