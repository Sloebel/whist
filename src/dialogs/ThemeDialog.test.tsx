import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import ThemeDialog from './ThemeDialog';
import { applySavedTheme } from '../style/themes';

const currentTheme = () => document.documentElement.dataset.theme;

beforeEach(() => {
	localStorage.clear();
	delete document.documentElement.dataset.theme;
});

it('uses the calm theme until the player chooses', () => {
	applySavedTheme();
	expect(currentTheme()).toBe('calm');
});

it('uses the calm theme when the saved one no longer exists', () => {
	localStorage.setItem('theme', 'removed-theme');
	applySavedTheme();
	expect(currentTheme()).toBe('calm');
});

it('changes the theme right away and keeps it after a reload', () => {
	applySavedTheme();
	render(<ThemeDialog visible={true} />);
	expect(screen.getByLabelText('Calm green')).toBeChecked();

	fireEvent.click(screen.getByLabelText('Classic green'));
	expect(currentTheme()).toBe('classic');
	expect(screen.getByLabelText('Classic green')).toBeChecked();

	delete document.documentElement.dataset.theme;
	applySavedTheme();
	expect(currentTheme()).toBe('classic');
});
