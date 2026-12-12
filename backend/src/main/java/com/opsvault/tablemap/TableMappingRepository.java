package com.opsvault.tablemap;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface TableMappingRepository extends JpaRepository<TableMappingEntity, Long> {

    @Query("""
           SELECT m FROM TableMappingEntity m
           JOIN FETCH m.sourceTable st JOIN FETCH st.module
           JOIN FETCH m.targetTable tt JOIN FETCH tt.module
           WHERE (st.module.id = :moduleId OR tt.module.id = :moduleId)
             AND (:type IS NULL OR m.relationType = :type)
           ORDER BY m.id DESC
           """)
    List<TableMappingEntity> findByModuleAndType(@Param("moduleId") Long moduleId,
                                                 @Param("type") String type);
}