export const SUMMIT_SECONDS=12;

// Only climb progress arms the first sky event. A fall cannot retrigger it.
export class Signal {
  age=-1;
  sent=false;
  memory=0;
  update(dt:number,progress:number){
    if(this.age<0 && progress>=.58) this.age=0;
    if(this.age>=0) this.age+=dt;
    this.memory=Math.max(0,this.memory-dt);
  }
}
