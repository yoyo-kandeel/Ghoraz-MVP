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
  const left = new Button('KeyA'), gas = new Button('KeyW'), signal=new Button('KeyQ'), hazard=new Button('KeyZ'), rear=new Button('KeyB'), reverse=new Button('KeyX'), brake=new Button('KeyS');
  const wheel=Object.assign(new Button('wheel'),{style:{setProperty(){}},getBoundingClientRect:()=>({left:0,width:100})});
  const doc = Object.assign(new EventTarget(), {
    hidden: false, hasFocus: () => true, querySelectorAll: () => [left, gas,signal,hazard,rear,reverse,brake],getElementById:()=>wheel,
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
  event(signal,'pointerdown',{pointerId:3});assert.equal(input.read().signal,1);
  event(signal,'pointerup',{pointerId:3});assert.equal(input.read().signal,1);
  event(hazard,'pointerdown',{pointerId:4});assert.equal(input.read().hazard,true);
  event(rear,'pointerdown',{pointerId:5});assert.equal(input.read().rearLook,true);
  event(rear,'pointerup',{pointerId:5});assert.equal(input.read().rearLook,false);
  event(wheel,'pointerdown',{pointerId:6,clientX:10});assert.equal(input.read().steer,1);
  event(wheel,'pointermove',{pointerId:6,clientX:90});assert.equal(input.read().steer,-1);
  event(gas,'pointerdown',{pointerId:7});assert.equal(input.read().throttle,1);
  event(wheel,'pointercancel',{pointerId:6});assert.equal(input.read().steer,0);
  event(reverse,'pointerdown',{pointerId:8});assert.equal(input.read().reverse,1);
  event(reverse,'pointercancel',{pointerId:8});assert.equal(input.read().reverse,0);
  event(brake,'pointerdown',{pointerId:9});assert.equal(input.read().brake,1);assert.equal(input.read().legacyBrakeReverse,false);
  event(brake,'pointerup',{pointerId:9});
  event(keyboard,'keydown',{code:'KeyS',repeat:false});assert.equal(input.read().legacyBrakeReverse,true);
  event(keyboard,'keyup',{code:'KeyS'});
  input.setEnabled(false);assert.equal(input.read().throttle,0);input.setEnabled(true);
  pads = [{connected:true,mapping:'standard',axes:[.05],buttons:[]}];
  assert.equal(input.read().steer,0);
  pads = [{connected:true,mapping:'standard',axes:[-.8],buttons:Array.from({length:8},(_,i)=>({value:i===7?.8:0,pressed:false}))}];
  assert.ok(input.read().steer>.7);
  assert.equal(input.read().throttle,.8);
  doc.hidden = true;
  assert.equal(input.read().throttle,0);
  console.log('Keyboard, touch, and gamepad input tests passed');
}
