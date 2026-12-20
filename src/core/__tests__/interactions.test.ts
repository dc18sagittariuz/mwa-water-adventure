import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { InteractionSystem, type Interactable } from '../Interactions';

const spot = (id: string, x: number, priority = 1): Interactable => ({
  id, tag: id, pos: new THREE.Vector3(x, 0, 0), radius: 3, priority, label: () => id, onInteract: () => {},
});

describe('E-key target choice', () => {
  it('prefers the quest-related spot over a closer sign', () => {
    const s = new InteractionSystem();
    s.add(spot('sign', 0.5));
    s.add(spot('quest_tap', 2));
    const p = new THREE.Vector3(0, 0, 0);
    expect(s.update(p)?.id).toBe('sign');
    s.relevance = (i) => (i.id === 'quest_tap' ? 3 : 0);
    expect(s.update(p)?.id).toBe('quest_tap');
  });

  it('Tab cycles through nearby spots and the choice sticks while in range', () => {
    const s = new InteractionSystem();
    s.add(spot('a', 0.5));
    s.add(spot('b', 1));
    const p = new THREE.Vector3(0, 0, 0);
    expect(s.update(p)?.id).toBe('a');
    expect(s.cycle()?.id).toBe('b');
    expect(s.update(p)?.id).toBe('b');
    // เดินออกนอกระยะของ b: กลับไปเลือกตามปกติ
    expect(s.update(new THREE.Vector3(-2.2, 0, 0))?.id).toBe('a');
  });
});
