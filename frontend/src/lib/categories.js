import {
    Clapperboard, GraduationCap, HeartPulse, Receipt, ShoppingBag, Tag, TramFront, UtensilsCrossed,
} from 'lucide-react';
import { cssVar } from './theme';

/**
 * Every category, built-in or the user's own, falls into one of eight buckets. Each bucket has
 * a label, an icon and a colour token (--cat-*) that changes with the theme. Category names
 * are matched by keyword, so "Swiggy" lands in food and "Netflix" in entertainment.
 */
export const CATEGORY_BUCKETS = {
    food: { label: 'Food', icon: UtensilsCrossed, token: '--cat-food' },
    transport: { label: 'Transport', icon: TramFront, token: '--cat-transport' },
    shopping: { label: 'Shopping', icon: ShoppingBag, token: '--cat-shopping' },
    bills: { label: 'Bills', icon: Receipt, token: '--cat-bills' },
    health: { label: 'Health', icon: HeartPulse, token: '--cat-health' },
    entertainment: { label: 'Entertainment', icon: Clapperboard, token: '--cat-entertainment' },
    education: { label: 'Education', icon: GraduationCap, token: '--cat-education' },
    other: { label: 'Other', icon: Tag, token: '--cat-other' },
};

const RULES = [
    [/grocer|supermarket|vegetable|fruit|kirana|blinkit|zepto|bigbasket|dmart|food|dining|restaurant|\beat|meal|lunch|dinner|breakfast|snack|swiggy|zomato|takeaway|coffee|caf[eé]|chai|\btea\b/, 'food'],
    [/travel|trip|flight|holiday|vacation|hotel|\btour|fuel|petrol|diesel|\bcng\b|transport|commute|\bcab|taxi|uber|\bola\b|metro|\bbus\b|train|parking|toll|\bcar\b|bike|vehicle/, 'transport'],
    [/shop|cloth|fashion|apparel|amazon|flipkart|myntra|meesho|electronic|gift|beauty|salon|cosmetic/, 'shopping'],
    [/\brent|hous|\bhome|\bemi\b|mortgage|utilit|electric|power|water|\bbill|phone|mobile|recharge|internet|wi-?fi|broadband|insur|loan|debt|credit|\btax|\bgst\b|repair|household/, 'bills'],
    [/health|medic|doctor|hospital|pharma|clinic|dental|gym|fitness|sport|yoga|workout/, 'health'],
    [/entertain|movie|cinema|film|music|gam(e|ing)|concert|party|\bfun\b|outing|subscri|netflix|prime|hotstar|spotify|\bott\b/, 'entertainment'],
    [/educat|school|college|course|tuition|class|book|study|exam/, 'education'],
];

/** The bucket key ('food', 'bills', …) for a category name. */
export const categoryBucket = (name = '') => {
    const text = name.toLowerCase();
    return RULES.find(([pattern]) => pattern.test(text))?.[1] ?? 'other';
};

/** The category's colour as a CSS value (var(--cat-…)): for style props and class-free markup. */
export const categoryColor = (name) => `var(${CATEGORY_BUCKETS[categoryBucket(name)].token})`;

/**
 * Resolved colours (#rrggbb) for a chart's categories, for libraries that draw SVG attributes.
 * Use inside a component that calls useTheme(), so the chart redraws when the theme changes.
 */
export const chartCategoryColors = (names) => names.map((n) => cssVar(CATEGORY_BUCKETS[categoryBucket(n)].token));
