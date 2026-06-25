import { useState, useEffect, useCallback, useRef } from 'react';
import TelegramGuard from './components/TelegramGuard';
import ProductCard from './components/ProductCard';
import ProductDetail from './components/ProductDetail';
import Cart from './components/Cart';
import Profile from './components/Profile';
import PaymentResult from './components/PaymentResult';
import { CartProvider, useCart } from './context/CartContext';
import { useTelegram } from './hooks/useTelegram';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Badge from '@mui/material/Badge';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import PersonIcon from '@mui/icons-material/Person';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import './index.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

const AppContent = () => {
    const { user, setBackButton } = useTelegram();
    const { count } = useCart();

    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [animKey, setAnimKey] = useState(0);
    const [sortOrder, setSortOrder] = useState('asc');
    const [selectedProduct, setSelectedProduct] = useState(null);
    const [showCart, setShowCart] = useState(false);
    const [showProfile, setShowProfile] = useState(false);
    const [showPaymentResult, setShowPaymentResult] = useState(false);
    const [loading, setLoading] = useState(true);
    const [showScrollTop, setShowScrollTop] = useState(false);

    const containerRef = useRef(null);

    // Проверяем, находимся ли на странице результата оплаты
    useEffect(() => {
        const isPaymentResult = window.location.pathname.includes('payment-result') ||
            window.location.search.includes('orderId');
        if (isPaymentResult) {
            setShowPaymentResult(true);
        }
    }, []);

    useEffect(() => {
        const fetchData = async () => {
            try {
                setLoading(true);
                const [catRes, prodRes] = await Promise.all([
                    fetch(`${API_URL}/api/categories`),
                    fetch(`${API_URL}/api/products?sort=${sortOrder}${selectedCategory !== 'all' ? '&category=' + encodeURIComponent(selectedCategory) : ''}`)
                ]);
                const cats = await catRes.json();
                const prods = await prodRes.json();
                setCategories(cats);
                setProducts(prods);
                setAnimKey(prev => prev + 1);
            } catch (err) {
                console.error('Ошибка загрузки:', err);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, [selectedCategory, sortOrder]);

    useEffect(() => {
        const handleScroll = () => {
            const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
            setShowScrollTop(scrollTop > 300);
        };
        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const handleProductClick = useCallback((product) => {
        setSelectedProduct(product);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, []);

    const handleBack = useCallback(() => {
        if (selectedProduct) {
            setSelectedProduct(null);
        } else if (showCart) {
            setShowCart(false);
        } else if (showProfile) {
            setShowProfile(false);
        } else if (showPaymentResult) {
            setShowPaymentResult(false);
            window.history.replaceState({}, document.title, '/');
        }
    }, [selectedProduct, showCart, showProfile, showPaymentResult]);

    const handlePaymentBack = () => {
        setShowPaymentResult(false);
        window.history.replaceState({}, document.title, '/');
    };

    const scrollToTop = () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    // Сбрасываем кнопку назад, когда все модалки закрыты
    useEffect(() => {
        if (!selectedProduct && !showCart && !showProfile && !showPaymentResult) {
            setBackButton(false, null);
        }
        return () => {
            setBackButton(false, null);
        };
    }, [selectedProduct, showCart, showProfile, showPaymentResult, setBackButton]);

    if (loading) {
        return (
            <Box className="app-container loading-screen">
                <Box className="loading-content">
                    <Box className="loading-icon">🧶</Box>
                    <Typography color="text.secondary">Загрузка...</Typography>
                </Box>
            </Box>
        );
    }

    if (showPaymentResult) {
        return (
            <Box className="app-container">
                <PaymentResult onBack={handlePaymentBack} />
            </Box>
        );
    }

    if (selectedProduct) {
        return (
            <Box className="app-container">
                <ProductDetail product={selectedProduct} onBack={handleBack} />
            </Box>
        );
    }

    if (showCart) {
        return (
            <Box className="app-container">
                <Cart onBack={handleBack} onClose={() => setShowCart(false)} />
            </Box>
        );
    }

    if (showProfile) {
        return (
            <Box className="app-container">
                <Profile onBack={handleBack} />
            </Box>
        );
    }

    return (
        <Box className="app-container fade-in" ref={containerRef}>
            <Box className="app-header-fixed">
                <Box className="app-header-content">
                    <Typography className="app-title">SoftSeason</Typography>
                    <Box className="app-header-right">
                        <Typography className="app-user-greeting">
                            {user ? `Привет, ${user.first_name}!` : 'Вязаный уют'}
                        </Typography>
                        <IconButton onClick={() => setShowProfile(true)} color="inherit">
                            <PersonIcon />
                        </IconButton>
                        <IconButton onClick={() => setShowCart(true)} color="inherit">
                            <Badge badgeContent={count} color="error">
                                <ShoppingCartIcon />
                            </Badge>
                        </IconButton>
                    </Box>
                </Box>
            </Box>

            <Box className="categories-sticky">
                <Box className="filters-scroll">
                    <Chip
                        label="Все"
                        onClick={() => setSelectedCategory('all')}
                        className={`filter-chip ${selectedCategory === 'all' ? 'active' : ''}`}
                    />
                    {categories.map(cat => (
                        <Chip
                            key={cat}
                            label={cat}
                            onClick={() => setSelectedCategory(cat)}
                            className={`filter-chip ${selectedCategory === cat ? 'active' : ''}`}
                        />
                    ))}
                </Box>
            </Box>

            <Box className="sort-bar">
                <Typography className="sort-count">{products.length} товаров</Typography>
                <Button
                    onClick={() => setSortOrder(s => s === 'asc' ? 'desc' : 'asc')}
                    variant="outlined"
                    size="small"
                    startIcon={<ArrowUpwardIcon sx={{ transform: sortOrder === 'asc' ? 'rotate(0deg)' : 'rotate(180deg)' }} />}
                    sx={{
                        borderRadius: '10px',
                        textTransform: 'none',
                        fontSize: '12px',
                        borderColor: 'rgba(128,128,128,0.2)'
                    }}
                >
                    Цена {sortOrder === 'asc' ? '↑' : '↓'}
                </Button>
            </Box>

            <Box className={`product-grid fade-in-grid`} key={animKey}>
                {products.map(product => (
                    <ProductCard
                        key={product.id}
                        product={product}
                        onClick={() => handleProductClick(product)}
                    />
                ))}
            </Box>

            {showScrollTop && (
                <IconButton
                    className="scroll-top-btn"
                    onClick={scrollToTop}
                    sx={{
                        position: 'fixed',
                        bottom: 80,
                        right: 16,
                        bgcolor: 'var(--tg-btn)',
                        color: 'var(--tg-btn-text)',
                        '&:hover': { bgcolor: 'var(--tg-btn)' },
                        boxShadow: 2,
                        zIndex: 99,
                    }}
                >
                    <ArrowUpwardIcon />
                </IconButton>
            )}
        </Box>
    );
};

function App() {
    return (
        <TelegramGuard>
            <CartProvider>
                <AppContent />
            </CartProvider>
        </TelegramGuard>
    );
}

export default App;