export interface Landmark {
  id: string;
  name: string;
  x: number;
  z: number;
  y?: number;
  blurb: string;
}

export const LANDMARKS: Landmark[] = [
  { id: "stadium", name: "DKR Memorial Stadium", x: 0, z: -78, y: 8, blurb: "Home of the Longhorns. Official capacity: 100,119." },
  { id: "gate", name: "Stadium, Gate 1", x: 0, z: -48, blurb: "Walk in with the crowd and find your seats." },
  { id: "tower", name: "UT Tower / Main Building", x: 0, z: 8, y: 18, blurb: "The 27-story Tower is bathed in orange after Longhorn success." },
  { id: "southmall", name: "South Mall", x: 0, z: 28, blurb: "The lawn between the Tower and the stadium." },
  { id: "fountain", name: "Littlefield Fountain", x: 0, z: 42, blurb: "Campus fountain on the south mall axis." },
  { id: "pcl", name: "PCL / Perry-Castañeda Library", x: 28, z: 18, blurb: "Main campus library on the east side of the mall." },
  { id: "gregory", name: "Gregory Gym", x: -26, z: 22, blurb: "Historic gym west of the Tower." },
  { id: "blanton", name: "Blanton Museum of Art", x: 36, z: 48, blurb: "Campus art museum near the stadium side of campus." },
  { id: "lbj", name: "LBJ Lawn", x: 42, z: 8, blurb: "Open lawn by the LBJ Library side of campus." },
  { id: "drag", name: "The Drag", x: -78, z: 24, blurb: "Guadalupe Street west of campus, full of gameday food." },
  { id: "dirty", name: "Dirty Martin's", x: -86, z: 8, blurb: "A longtime Drag burger stop." },
  { id: "scholz", name: "Scholz Garten", x: 58, z: 36, blurb: "Historic beer garden east of campus." },
  { id: "capitol", name: "Texas Capitol", x: 0, z: 118, blurb: "The pink granite Capitol south of campus." },
  { id: "congress", name: "Congress Avenue", x: 0, z: 148, blurb: "The avenue running from campus toward downtown." },
  { id: "sixth", name: "6th Street", x: 18, z: 168, blurb: "Downtown Austin's historic entertainment street." },
  { id: "driskill", name: "The Driskill", x: -10, z: 158, blurb: "Historic hotel on 6th and Brazos." },
];

export const CHECKLIST = [
  { id: "park", title: "Park and walk in", detail: "Start on South Mall and head toward the stadium." },
  { id: "taco", title: "Eat something", detail: "Find the Drag and grab a gameday bite." },
  { id: "tailgate", title: "Work the tailgate", detail: "Stop by the lawn near the stadium." },
  { id: "hookem", title: "Throw Hook 'em", detail: "Use Hook 'em anywhere on campus." },
  { id: "fight", title: "Yell Texas! Fight!", detail: "Stand in the stadium and start the chant." },
  { id: "tower", title: "See the Tower", detail: "Visit the Main Building and light it orange at night." },
  { id: "kickoff", title: "Get inside for kickoff", detail: "Fast-travel or walk to Gate 1 before kickoff." },
];
