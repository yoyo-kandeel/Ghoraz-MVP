import assert from 'node:assert/strict';
import { createKeyboard } from '../src/input/keyboard';

export function testDriveInputs() {
  const keyboard = new EventTarget();
  class Button extends EventTarget {
    dataset: { drive: string };
    classList = { add() {}, remove() {}, toggle() {} };
    constructor(code: string) { super(); this.dataset = { drive: code }; }
    setPointerCapture() {}
  }
  const left = new Button('KeyA'), gas = new Button('KeyW');
  const doc = Object.assign(new EventTarget(), {
    hidden: false, hasFocus: () => true, querySelectorAll: () => [left, gas],
  });
  let pads: unknown[] = [];
  Object.defineProperty(globalThis, 'document', { value: doc, configurable: true });
  Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true });
  Object.defineProperty(globalThis, 'addEventListener', { value: keyboard.addEventListener.bind(keyboard), configurable: true });
  const input = createKeyboard();
  const event = (target: EventTarget, name: string, attributes: Record<string, unknown>) =>
    target.dispatchEvent(Object.assign(new Event(name, {cancelable: true}), attributes));
  event(keyboard,'keydown',{code:'KeyA',repeat:false});
  assert.equal(input.read().steer,1);
  event(keyboard,'keyup',{code:'KeyA'});
  assert.equal(input.read().steer,0);
  event(left,'pointerdown',{pointerId:1});
  event(gas,'pointerdown',{pointerId:2});
  assert.equal(input.read().steer,1);
  assert.equal(input.read().throttle,1);
  event(left,'pointercancel',{pointerId:1});
  assert.equal(input.read().steer,0);
  assert.equal(input.read().throttle,1);
  event(keyboard,'blur',{});
  assert.equal(input.read().throttle,0);
  pads = [{connected:true,mapping:'standard',axes:[.05],buttons:[]}];
  assert.equal(input.read().steer,0);
  pads = [{connected:true,mapping:'standard',axes:[-.8],buttons:Array.from({length:8},(_,i)=>({value:i===7?.8:0,pressed:false}))}];
  assert.ok(input.read().steer>.7);
  assert.equal(input.read().throttle,.8);
  doc.hidden = true;
  assert.equal(input.read().throttle,0);
  console.log('Keyboard, touch, and gamepad input tests passed');
}
