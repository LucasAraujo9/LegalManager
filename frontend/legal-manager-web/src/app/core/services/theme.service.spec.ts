import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('alterna entre claro e escuro e persiste a escolha', () => {
    const service = TestBed.inject(ThemeService);
    service.set('light');
    service.toggle();
    expect(service.theme()).toBe('dark');
    expect(localStorage.getItem('lm-theme')).toBe('dark');
  });

  it('usa a preferência salva ao iniciar', () => {
    localStorage.setItem('lm-theme', 'dark');
    TestBed.resetTestingModule();
    expect(TestBed.inject(ThemeService).isDark()).toBe(true);
  });
});
