import { type ImportDataType } from '@/db/enums';
import { type AnyImportDefinition, type ImportTypeInfo } from './definition';
import { datasetImport } from './dataset/dataset.import';
import { studentImport } from './student.import';

/**
 * Registry DUY NHẤT các loại nhập (docs/rules/12), theo thứ tự nạp trong quy trình vận hành.
 * Khung nhập chỉ duyệt registry — thêm loại = thêm 1 file + 1 dòng ở đây.
 */
const DEFINITIONS: Record<ImportDataType, AnyImportDefinition> = {
  STUDENT: studentImport,
  COURSE_DATASET: datasetImport,
};

export function getImportDefinition(dataType: string): AnyImportDefinition | null {
  return DEFINITIONS[dataType as ImportDataType] ?? null;
}

export function allImportTypes(): ImportTypeInfo[] {
  return Object.values(DEFINITIONS).map((d) => ({
    dataType: d.dataType,
    label: d.label,
    requiresTerm: d.requiresTerm,
    templatePath: d.templatePath,
  }));
}
