/** Shared virtual gearbox for sound and HUD. Arcade estimate, not real vehicle telemetry. */
export interface DrivetrainFrame {gear:number;rpm:number;load:number;boost:number;shifted:boolean;lifted:boolean}
export class Drivetrain {
  private gear=1;private rpm=850;private load=0;
  update(speedKmh:number,throttle:number,turbo:number,reverse:boolean,dt:number):DrivetrainFrame{
    const speed=Math.abs(speedKmh), old=this.gear,oldLoad=this.load;
    if(reverse)this.gear=-1;
    else{
      if(this.gear<1)this.gear=1;
      const thresholds=[0,38,70,110,155,210,290];
      if(this.gear<6&&speed>thresholds[this.gear]*(.80+.2*throttle))this.gear++;
      if(this.gear>1&&speed<thresholds[this.gear-1]*.72)this.gear--;
    }
    const ratios=[0,115,63,43,32,24,19], target=Math.min(6900,850+speed*(reverse?115:ratios[this.gear])+throttle*(speed<4?1350:350));
    this.rpm+=(target-this.rpm)*(1-Math.exp(-dt*(this.gear!==old?18:8)));
    this.load=throttle;
    return {gear:this.gear,rpm:this.rpm,load:throttle,boost:turbo/3*throttle*Math.min(1,Math.max(0,(this.rpm-1600)/2600)),shifted:old!==this.gear,lifted:oldLoad>.65&&throttle<.2};
  }
}
