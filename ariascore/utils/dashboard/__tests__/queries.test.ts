import { createEmptyDashboardData, getDashboardData } from '../queries';
import { getMusicWithAllData, getSetlistSummaries } from '../../database';
import { listEvents } from '../../../src/services/events/repository';
import type { MusicEvent } from '../../../src/services/events/model';
import { countActiveTargets } from '../../../src/services/practice/repository';

jest.mock('@react-native-async-storage/async-storage',()=>({getItem:jest.fn()}));
jest.mock('../../database',()=>({
  getMusicWithAllData:jest.fn(),
  getSetlistSummaries:jest.fn(),
}));
jest.mock('../../../src/services/practice/repository',()=>({countActiveTargets:jest.fn(),localToday:()=> '2026-12-28'}));
jest.mock('../../../src/services/events/repository',()=>({listEvents:jest.fn()}));

beforeEach(()=>{
  jest.clearAllMocks();
  jest.mocked(getMusicWithAllData).mockResolvedValue([]);
  jest.mocked(getSetlistSummaries).mockResolvedValue([]);
  jest.mocked(listEvents).mockResolvedValue([]);
});

test('initial dashboard has zero practice targets',()=>{
  expect(createEmptyDashboardData().totalPracticeTargets).toBe(0);
});

test('dashboard refresh requests the current active target count on every load',async()=>{
  jest.mocked(getMusicWithAllData).mockResolvedValue([]);
  jest.mocked(getSetlistSummaries).mockResolvedValue([]);
  jest.mocked(countActiveTargets).mockResolvedValueOnce(0).mockResolvedValueOnce(3).mockResolvedValueOnce(1);
  for(const count of [0,3,1]){
    expect((await getDashboardData()).totalPracticeTargets).toBe(count);
  }
  expect(countActiveTargets).toHaveBeenCalledTimes(3);
});


const event=(id:string,day:string,status:MusicEvent['status']='planned',title=id):MusicEvent=>({
  id,day,status,title,kind:'Service',location:'',notes:'',repertoire_id:null,
});

test('dashboard shows only upcoming planned events in date order, even without scores',async()=>{
  jest.mocked(countActiveTargets).mockResolvedValue(0);
  jest.mocked(listEvents).mockResolvedValue([
    event('later','2027-01-06'),
    event('cancelled','2026-12-29','cancelled'),
    event('past','2026-12-27'),
    event('today','2026-12-28'),
    event('completed','2026-12-28','completed'),
    event('tomorrow-b','2026-12-29','planned','B'),
    event('tomorrow-a','2026-12-29','planned','A'),
  ]);
  const data=await getDashboardData();
  expect(data.totalScores).toBe(0);
  expect(data.upcomingEvents.map(e=>e.id)).toEqual(['today','tomorrow-a','tomorrow-b','later']);
});

test('dashboard refresh removes events after deletion or status changes',async()=>{
  jest.mocked(countActiveTargets).mockResolvedValue(0);
  jest.mocked(listEvents)
    .mockResolvedValueOnce([event('service','2026-12-29')])
    .mockResolvedValueOnce([event('service','2026-12-29','cancelled')])
    .mockResolvedValueOnce([]);
  expect(createEmptyDashboardData().upcomingEvents).toEqual([]);
  expect((await getDashboardData()).upcomingEvents).toHaveLength(1);
  expect((await getDashboardData()).upcomingEvents).toEqual([]);
  expect((await getDashboardData()).upcomingEvents).toEqual([]);
});
