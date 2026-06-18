import { useEffect, useState } from 'react';
import ImageSlider from './ImageSlider';
import { useCart } from '../context/CartContext';
import { useTelegram } from '../hooks/useTelegram';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import FormControl from '@mui/material/FormControl';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';

const sizes = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL'];

const ProductDetail = ({ product, onBack }) => {
    const { addToCart, removeFromCart, items } = useCart();
    const { hapticFeedback, setBackButton } = useTelegram();
    const [selectedSize, setSelectedSize] = useState(sizes[3]); // M по умолчанию
    const [added, setAdded] = useState(false);

    const itemKey = `${product.id}-${selectedSize}`;
    const inCart = items.some(i => (i.key || `${i.id}-${i.size || 'default'}`) === itemKey);

    useEffect(() => {
        setBackButton(true, onBack);
        return () => setBackButton(false, null);
    }, [setBackButton, onBack]);

    const handleAdd = () => {
        hapticFeedback('medium');
        addToCart(product, selectedSize);
        setAdded(true);
        setTimeout(() => setAdded(false), 1500);
    };

    const handleRemove = () => {
        hapticFeedback('medium');
        removeFromCart(itemKey);
    };

    const mainImages = product.img || [];

    const fields = [
        { label: 'Артикул', value: product.title },
        { label: 'Категория', value: product.category },
        { label: 'Материал', value: product.material },
        { label: 'Цвет', value: product.color },
        { label: 'Длина', value: product.length },
        { label: 'Ширина', value: product.width },
        { label: 'Рукав', value: product.sleeve },
        { label: 'Вес', value: product.weight ? product.weight + ' г' : '-' },
        { label: 'Наличие', value: product.available ? 'В наличии' : 'Нет в наличии' },
    ].filter(f => f.value && f.value !== '-' && f.value !== '0');

    return (
        <Box className="fade-in">
            <ImageSlider images={mainImages} alt={product.title} />

            <Box sx={{ py: 2 }}>
                <Typography className="detail-title">{product.title}</Typography>
                <Typography className="detail-price">
                    {product.price.toLocaleString('ru-RU')} ₽
                </Typography>

                <Box className="detail-section">
                    <Typography className="detail-section-title">Размер</Typography>
                    <FormControl fullWidth size="small">
                        <Select
                            value={selectedSize}
                            onChange={(e) => setSelectedSize(e.target.value)}
                        >
                            {sizes.map(s => (
                                <MenuItem key={s} value={s}>{s}</MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                </Box>

                <Box className="detail-section">
                    <Typography className="detail-section-title">Описание</Typography>
                    <Typography className="detail-desc">{product.desc}</Typography>
                </Box>

                <Box className="detail-section">
                    <Typography className="detail-section-title">Характеристики</Typography>
                    {fields.map((field, i) => (
                        <Box key={i} className="detail-row">
                            <Typography className="detail-label">{field.label}</Typography>
                            <Typography className="detail-value">{field.value}</Typography>
                        </Box>
                    ))}
                </Box>

                {product.imgM && (
                    <Box className="detail-section">
                        <Typography className="detail-section-title">Ткань</Typography>
                        <Box className="detail-fabric">
                            <Box className="detail-fabric-circle">
                                <img src={product.imgM} alt="Ткань" />
                            </Box>
                            <Typography className="detail-fabric-label">Состав ткани</Typography>
                        </Box>
                    </Box>
                )}

                {inCart ? (
                    <Button
                        onClick={handleRemove}
                        variant="contained"
                        fullWidth
                        size="large"
                        color="error"
                        startIcon={<CloseIcon />}
                    >
                        Убрать из корзины
                    </Button>
                ) : (
                    <Button
                        onClick={handleAdd}
                        variant="contained"
                        fullWidth
                        size="large"
                        className={`detail-add-btn ${added ? 'added' : ''}`}
                        startIcon={added ? <CheckIcon /> : null}
                    >
                        {added ? 'Добавлено' : 'В корзину'}
                    </Button>
                )}
            </Box>
        </Box>
    );
};

export default ProductDetail;