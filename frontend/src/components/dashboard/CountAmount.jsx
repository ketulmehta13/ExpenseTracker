import React from 'react';
import { useReducedMotion } from 'framer-motion';
import CountUp from '../reactbits/CountUp';
import { formatCurrency } from '../../lib/formatters';

/**
 * A rupee amount that counts up when it first appears (en-IN grouping: ₹1,25,000.00).
 * With "reduce motion" on it is plain text from the start.
 */
const CountAmount = ({ value, negative = false }) => {
    const reduce = useReducedMotion();
    const format = (v) => `${negative ? '−' : ''}${formatCurrency(Math.abs(v))}`;
    if (reduce) return format(value);
    return <CountUp to={Math.abs(value)} duration={0.8} trigger="load" formatter={format} />;
};

export default CountAmount;
