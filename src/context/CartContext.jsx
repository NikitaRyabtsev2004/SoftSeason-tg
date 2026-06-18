import { createContext, useContext, useState, useCallback, useEffect } from 'react';

const CartContext = createContext(null);
const CART_STORAGE_KEY = 'softseason_cart';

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

    const addToCart = useCallback((product, selectedSize = null) => {
        setItems(prev => {
            const itemKey = `${product.id}-${selectedSize || 'default'}`;
            const existing = prev.find(i => `${i.id}-${i.size || 'default'}` === itemKey);

            if (existing) {
                return prev.map(i =>
                    `${i.id}-${i.size || 'default'}` === itemKey
                        ? { ...i, qty: i.qty + 1 }
                        : i
                );
            }

            return [...prev, {
                ...product,
                size: selectedSize,
                qty: 1,
                key: itemKey
            }];
        });
    }, []);

    const removeFromCart = useCallback((key) => {
        setItems(prev => prev.filter(i => (i.key || `${i.id}-${i.size || 'default'}`) !== key));
    }, []);

    const updateQty = useCallback((key, qty) => {
        if (qty <= 0) {
            removeFromCart(key);
            return;
        }
        setItems(prev => prev.map(i =>
            (i.key || `${i.id}-${i.size || 'default'}`) === key ? { ...i, qty } : i
        ));
    }, [removeFromCart]);

    const clearCart = useCallback(() => setItems([]), []);

    const total = items.reduce((sum, i) => sum + i.price * i.qty, 0);
    const count = items.reduce((sum, i) => sum + i.qty, 0);

    return (
        <CartContext.Provider value={{ items, addToCart, removeFromCart, updateQty, clearCart, total, count }}>
            {children}
        </CartContext.Provider>
    );
};

export const useCart = () => {
    const ctx = useContext(CartContext);
    if (!ctx) throw new Error('useCart must be used within CartProvider');
    return ctx;
};