package com.opsvault.tablemap;

import com.opsvault.common.ResourceNotFoundException;
import com.opsvault.module.ModuleEntity;
import com.opsvault.module.ModuleService;
import com.opsvault.tablemap.TableMapDto.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;

@Service
public class TableMapService {

    private static final Set<String> VALID_TYPES = Set.of("1_TO_N", "N_TO_1", "N_TO_N");

    private final DbTableRepository dbTableRepository;
    private final TableMappingRepository mappingRepository;
    private final ModuleService moduleService;

    public TableMapService(DbTableRepository dbTableRepository,
                           TableMappingRepository mappingRepository,
                           ModuleService moduleService) {
        this.dbTableRepository = dbTableRepository;
        this.mappingRepository = mappingRepository;
        this.moduleService = moduleService;
    }

    @Transactional(readOnly = true)
    public List<DbTableResponse> listTablesByModule(Long moduleId) {
        moduleService.getEntityOrThrow(moduleId);
        return dbTableRepository.findByModuleIdWithModule(moduleId).stream()
                .map(this::toTableResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<DbTableResponse> listAllTables() {
        return dbTableRepository.findAllWithModule().stream()
                .map(this::toTableResponse).toList();
    }

    @Transactional
    public DbTableResponse createTable(DbTableRequest req) {
        ModuleEntity module = moduleService.getEntityOrThrow(req.moduleId());
        DbTableEntity t = new DbTableEntity();
        t.setModule(module);
        t.setTableName(req.tableName().trim());
        t.setColumnsText(req.columnsText() != null ? req.columnsText() : "");
        t.setDescription(req.description());
        return toTableResponse(dbTableRepository.save(t));
    }

    @Transactional
    public DbTableResponse updateTable(Long id, DbTableRequest req) {
        DbTableEntity t = getTableOrThrow(id);
        t.setTableName(req.tableName().trim());
        t.setColumnsText(req.columnsText() != null ? req.columnsText() : "");
        t.setDescription(req.description());
        return toTableResponse(dbTableRepository.save(t));
    }

    @Transactional
    public void deleteTable(Long id) {
        if (!dbTableRepository.existsById(id)) {
            throw new ResourceNotFoundException("Table not found: " + id);
        }
        dbTableRepository.deleteById(id);
    }

    @Transactional(readOnly = true)
    public List<MappingResponse> listMappingsByModule(Long moduleId, String relationType) {
        moduleService.getEntityOrThrow(moduleId);
        String filter = (relationType != null && !relationType.isBlank()) ? relationType.trim().toUpperCase() : null;
        if (filter != null && !VALID_TYPES.contains(filter)) {
            throw new IllegalArgumentException("Invalid relation type: " + filter);
        }
        return mappingRepository.findByModuleAndType(moduleId, filter).stream()
                .map(this::toMappingResponse).toList();
    }

    @Transactional
    public MappingResponse createMapping(MappingRequest req) {
        String type = req.relationType().trim().toUpperCase();
        if (!VALID_TYPES.contains(type)) {
            throw new IllegalArgumentException("relationType must be 1_TO_N, N_TO_1, or N_TO_N");
        }
        if (req.sourceTableId().equals(req.targetTableId())) {
            throw new IllegalArgumentException("sourceTableId and targetTableId cannot be the same table");
        }
        DbTableEntity source = getTableOrThrow(req.sourceTableId());
        DbTableEntity target = getTableOrThrow(req.targetTableId());

        TableMappingEntity m = new TableMappingEntity();
        m.setSourceTable(source);
        m.setTargetTable(target);
        m.setRelationType(type);
        m.setJoinColumn(req.joinColumn().trim());
        m.setNotes(req.notes());
        return toMappingResponse(mappingRepository.save(m));
    }

    @Transactional
    public void deleteMapping(Long id) {
        if (!mappingRepository.existsById(id)) {
            throw new ResourceNotFoundException("Mapping not found: " + id);
        }
        mappingRepository.deleteById(id);
    }

    private DbTableEntity getTableOrThrow(Long id) {
        return dbTableRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Table not found: " + id));
    }

    private DbTableResponse toTableResponse(DbTableEntity t) {
        return new DbTableResponse(
                t.getId(), t.getModule().getId(), t.getModule().getName(),
                t.getTableName(), t.getColumnsText(), t.getDescription(), t.getUpdatedAt()
        );
    }

    private MappingResponse toMappingResponse(TableMappingEntity m) {
        return new MappingResponse(
                m.getId(),
                m.getSourceTable().getId(), m.getSourceTable().getTableName(),
                m.getSourceTable().getModule().getId(), m.getSourceTable().getModule().getName(),
                m.getTargetTable().getId(), m.getTargetTable().getTableName(),
                m.getTargetTable().getModule().getId(), m.getTargetTable().getModule().getName(),
                m.getRelationType(), m.getJoinColumn(), m.getNotes()
        );
    }
}