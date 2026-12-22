import { createEmptyDashboardData, getDashboardData } from '../queries';
import { getMusicWithAllData, getSetlistSummaries } from '../../database';
import { countActiveTargets } from '../../../src/services/practice/repository';

jest.mock('@react-native-async-storage/async-storage',()=>({getItem:jest.fn()}));
jest.mock('../../database',()=>({
  getMusicWithAllData:jest.fn(),
  getSetlistSummaries:jest.fn(),
}));
jest.mock('../../../src/services/practice/repository',()=>({countActiveTargets:jest.fn()}));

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
