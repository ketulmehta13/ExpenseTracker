import { describe, expect, it } from 'vitest';
import { CATEGORY_BUCKETS, categoryBucket, categoryColor } from '../categories';

describe('categoryBucket', () => {
    it.each([
        ['Food & Dining', 'food'],
        ['Groceries', 'food'],
        ['Swiggy', 'food'],
        ['Transport', 'transport'],
        ['Uber rides', 'transport'],
        ['Shopping', 'shopping'],
        ['Rent', 'bills'],
        ['Electricity Bill', 'bills'],
        ['Healthcare', 'health'],
        ['Gym', 'health'],
        ['Netflix', 'entertainment'],
        ['Education', 'education'],
        ['Salary', 'other'],
        ['', 'other'],
    ])('puts %j in %s', (name, bucket) => {
        expect(categoryBucket(name)).toBe(bucket);
    });

    it('matches whole words where a substring would mislead', () => {
        expect(categoryBucket('Teachers')).not.toBe('food'); // "tea" is a word boundary match only
        expect(categoryBucket('Carpet')).not.toBe('transport');
    });

    it('defaults to other when called without a name', () => {
        expect(categoryBucket()).toBe('other');
    });
});

describe('categoryColor', () => {
    it('returns the theme variable of the bucket', () => {
        expect(categoryColor('Swiggy')).toBe('var(--cat-food)');
        expect(categoryColor('Something new')).toBe('var(--cat-other)');
    });

    it('has a label, icon and token for every bucket', () => {
        for (const bucket of Object.values(CATEGORY_BUCKETS)) {
            expect(bucket.label).toBeTruthy();
            expect(bucket.icon).toBeTruthy();
            expect(bucket.token).toMatch(/^--cat-/);
        }
    });
});
