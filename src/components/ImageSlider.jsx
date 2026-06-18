import { useState, useCallback } from 'react';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';

const ImageSlider = ({ images, alt, showFabric = false, fabricImg }) => {
    const [current, setCurrent] = useState(0);
    const [touchStart, setTouchStart] = useState(null);
    const [touchEnd, setTouchEnd] = useState(null);

    const minSwipeDistance = 50;

    const onTouchStart = (e) => {
        setTouchEnd(null);
        setTouchStart(e.targetTouches[0].clientX);
    };

    const onTouchMove = (e) => {
        setTouchEnd(e.targetTouches[0].clientX);
    };

    const onTouchEnd = () => {
        if (!touchStart || !touchEnd) return;
        const distance = touchStart - touchEnd;
        if (distance > minSwipeDistance) next();
        if (distance < -minSwipeDistance) prev();
    };

    const next = useCallback(() => {
        setCurrent(c => (c + 1) % images.length);
    }, [images.length]);

    const prev = useCallback(() => {
        setCurrent(c => (c - 1 + images.length) % images.length);
    }, [images.length]);

    if (!images || images.length === 0) return null;

    return (
        <Box className="slider-container"
             onTouchStart={onTouchStart}
             onTouchMove={onTouchMove}
             onTouchEnd={onTouchEnd}>

            <img
                src={images[current]}
                alt={alt}
                className="slider-image"
                draggable={false}
            />

            {showFabric && fabricImg && (
                <Box className="fabric-badge">
                    <img src={fabricImg} alt="Ткань" />
                </Box>
            )}

            {images.length > 1 && (
                <>
                    <Box className="slider-dots">
                        {images.map((_, i) => (
                            <Box
                                key={i}
                                className={`slider-dot ${i === current ? 'active' : ''}`}
                                onClick={() => setCurrent(i)}
                            />
                        ))}
                    </Box>

                    <IconButton onClick={prev} className="slider-btn prev" size="small">
                        <ChevronLeftIcon />
                    </IconButton>

                    <IconButton onClick={next} className="slider-btn next" size="small">
                        <ChevronRightIcon />
                    </IconButton>
                </>
            )}
        </Box>
    );
};

export default ImageSlider;