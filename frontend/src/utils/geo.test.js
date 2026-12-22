import { distanceKm, formatKm, directionsUrl } from './geo';

test('distance between Cape Town and Stellenbosch is about 40 km', () => {
    const km = distanceKm(-33.9249, 18.4241, -33.9321, 18.8602);
    expect(km).toBeGreaterThan(38);
    expect(km).toBeLessThan(42);
});

test('the same point is zero km away', () => {
    expect(distanceKm(-33.9, 18.4, -33.9, 18.4)).toBeCloseTo(0, 5);
});

test('missing coordinates give no distance', () => {
    expect(distanceKm(null, 18, -33, 18)).toBeNull();
    expect(distanceKm(undefined, 18, -33, 18)).toBeNull();
});

test('distances are formatted briefly', () => {
    expect(formatKm(3.46)).toBe('3.5 km');
    expect(formatKm(24.6)).toBe('25 km');
    expect(formatKm(null)).toBe('');
});

test('directions link points at the destination', () => {
    expect(directionsUrl(-33.9, 18.4)).toContain('destination=-33.9,18.4');
});
