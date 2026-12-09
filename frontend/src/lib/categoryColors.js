/**
 * A colour for a category, picked from its name like its icon (see components/CategoryIcon.jsx),
 * so built-in categories, which have no colour of their own, are told apart at a glance.
 * Names nothing matches get a stable colour from the palette: the same name always looks the same.
 */
const COLOR_RULES = [
    [/grocer|supermarket|kirana|blinkit|zepto|bigbasket|dmart/, '#65a30d'],
    [/food|dining|restaurant|\beat|meal|lunch|dinner|breakfast|snack|swiggy|zomato|coffee|caf[eé]/, '#ea580c'],
    [/\brent|hous|\bhome|\bemi\b|mortgage/, '#4f46e5'],
    [/travel|trip|flight|holiday|vacation|hotel|transport|commute|\bcab|taxi|uber|fuel|petrol/, '#0284c7'],
    [/utilit|electric|power|water|\bbill|phone|mobile|recharge|internet/, '#d97706'],
    [/entertain|movie|cinema|music|gam(e|ing)|subscri|netflix|spotify|\bott\b/, '#7c3aed'],
    [/salary|income|wage|payroll|stipend|bonus|freelanc|business|client/, '#0d9488'],
    [/saving|invest|stock|mutual|\bsip\b|deposit/, '#16a34a'],
    [/shop|cloth|fashion|amazon|flipkart|myntra|electronic/, '#db2777'],
    [/health|medic|doctor|hospital|pharma|gym|fitness/, '#dc2626'],
];
const FALLBACK_COLORS = ['#0d9488', '#0284c7', '#4f46e5', '#7c3aed', '#db2777', '#ea580c', '#65a30d'];
const NEUTRAL = '#64748b';

export const categoryColor = (name = '') => {
    const text = name.toLowerCase();
    const match = COLOR_RULES.find(([pattern]) => pattern.test(text));
    if (match) return match[1];
    if (!text || /^(other|misc|uncategori[sz]ed)/.test(text)) return NEUTRAL;
    const hash = [...text].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
    return FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
};

/** Shades of the theme blue, darkest first, so the charts stay in one colour family. */
const BLUE_SHADES = ['#0b57d0', '#1a73e8', '#4c8df6', '#7baaf7', '#a8c7fa', '#c9dcfc', '#08439e', '#2f80ed'];

/**
 * Colours for a chart's categories, given in order from largest to smallest:
 * the largest gets the darkest blue and each smaller one a lighter shade.
 */
export const distinctCategoryColors = (names) => names.map((_, i) => BLUE_SHADES[i % BLUE_SHADES.length]);
