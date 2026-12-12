package com.opsvault.tablemap;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface DbTableRepository extends JpaRepository<DbTableEntity, Long> {

    @Query("SELECT t FROM DbTableEntity t JOIN FETCH t.module WHERE t.module.id = :moduleId ORDER BY t.tableName ASC")
    List<DbTableEntity> findByModuleIdWithModule(@Param("moduleId") Long moduleId);

    @Query("SELECT t FROM DbTableEntity t JOIN FETCH t.module ORDER BY t.module.name ASC, t.tableName ASC")
    List<DbTableEntity> findAllWithModule();

    @Query("""
           SELECT t FROM DbTableEntity t JOIN FETCH t.module
           WHERE LOWER(t.tableName) LIKE LOWER(CONCAT('%', :kw, '%'))
              OR LOWER(t.columnsText) LIKE LOWER(CONCAT('%', :kw, '%'))
              OR LOWER(COALESCE(t.description, '')) LIKE LOWER(CONCAT('%', :kw, '%'))
           ORDER BY t.tableName ASC
           """)
    List<DbTableEntity> searchAllModules(@Param("kw") String kw);
}